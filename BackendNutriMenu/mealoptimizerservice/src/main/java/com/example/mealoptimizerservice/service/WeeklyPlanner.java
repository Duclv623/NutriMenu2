package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.client.FoodCatalogIntegrationClient;
import com.example.mealoptimizerservice.config.WeeklySettings;
import com.example.mealoptimizerservice.config.WeeklySettings.Strategy;
import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import com.example.mealoptimizerservice.solver.CpSatMealOptimizationEngine;
import com.example.mealoptimizerservice.solver.CpSatMealOptimizationEngine.SolverExecutionResult;
import com.example.mealoptimizerservice.solver.CpSatMealOptimizationEngine.SolverInputContext;
import com.example.mealoptimizerservice.solver.WeeklySearch;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

import static org.springframework.http.HttpStatus.*;

@Slf4j
@RequiredArgsConstructor
final class WeeklyPlanner {
    private static final int[][] WAVES = {{0, 3, 6}, {1, 4}, {2, 5}};
    private static final int[][] ORDERED = {{0}, {1}, {2}, {3}, {4}, {5}, {6}};
    private final WeeklySettings settings;
    private final CpSatMealOptimizationEngine engine;
    private final ThreadPoolTaskExecutor executor;

    static String message(LocalDate first, int day, String problem) {
        return "Ngày " + first.plusDays(day) + " (ngày " + (day + 1) + "/7). " + problem + " Chưa lưu thực đơn tuần.";
    }

    static SolverInputContext eligible(SolverInputContext base, MealRepetitionPolicy.Neighbors neighbors, Long pin) {
        neighbors.requireAllowed(null, pin);
        var filtered = base.getCandidates().stream().filter(d -> !neighbors.ids().contains(d.getDishId())).toList();
        try {
            FoodCatalogIntegrationClient.requireMealGroups(filtered, base.getEnergyBand().slots());
        } catch (OptimizerBusinessException e) {
            if (filtered.size() == base.getCandidates().size()) throw e;
            throw new OptimizerBusinessException(e.getStatus(),
                    "Không đủ món sau khi tránh trùng trong hai ngày trước và sau. " + e.getMessage()
                    + " Hãy đổi ngày hoặc chọn một món trùng đủ điều kiện và xác nhận ăn lại.");
        }
        return base.toBuilder().candidates(filtered).includeDishId(pin).build();
    }

    List<SolverExecutionResult> solve(LocalDate first, SolverInputContext base, MealRepetitionPolicy history) {
        long deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(settings.budgetMs());
        // Fail before launching workers if even the saved calendar alone blocks a day.
        for (int day = 0; day < 7; day++) {
            try {
                eligible(base, history.around(first.plusDays(day)), day == 0 ? base.getIncludeDishId() : null);
            } catch (OptimizerBusinessException e) {
                throw new OptimizerBusinessException(e.getStatus(), message(first, day, e.getMessage()));
            }
        }
        boolean parallel = settings.strategy() != Strategy.SEQUENTIAL;
        try {
            return attempt(first, base, history.copy(), parallel, deadline);
        } catch (BlockedDay blocked) {
            if (!parallel || !blocked.retryable) throw blocked;
            if (deadline - System.nanoTime() <= 0) throw timeout(first, blocked.day);
            log.info("Weekly retry day={} remainingMs={}", blocked.day + 1, (deadline - System.nanoTime()) / 1_000_000);
            return attempt(first, base, history.copy(), false, deadline);
        }
    }

    private List<SolverExecutionResult> attempt(LocalDate first, SolverInputContext base,
            MealRepetitionPolicy calendar, boolean parallel, long deadline) {
        var week = new SolverExecutionResult[7];
        int[][] schedule = parallel ? WAVES : ORDERED;
        for (int waveIndex = 0; waveIndex < schedule.length; waveIndex++) {
            int[] wave = schedule[waveIndex];
            long waveStart = System.nanoTime();
            var inputs = new LinkedHashMap<Integer, SolverInputContext>();
            for (int day : wave) {
                var date = first.plusDays(day);
                var neighbors = calendar.around(date);
                try {
                    var ctx = eligible(base, neighbors, day == 0 ? base.getIncludeDishId() : null);
                    inputs.put(day, ctx.toBuilder().weeklyDate(date).weeklySearch(new WeeklySearch(settings)).build());
                } catch (OptimizerBusinessException ex) {
                    if (ex.getStatus() != UNPROCESSABLE_CONTENT) throw ex;
                    throw new BlockedDay(first, day, waveIndex > 0, ex.getMessage());
                }
            }
            for (int from = 0; from < wave.length; from += settings.parallelism()) {
                Map<Integer, SolverInputContext> batch = new LinkedHashMap<>();
                for (int i = from; i < Math.min(wave.length, from + settings.parallelism()); i++)
                    batch.put(wave[i], inputs.get(wave[i]));
                long now = System.nanoTime();
                long remaining = deadline - now;
                if (remaining <= 0) throw timeout(first, wave[from]);
                long slice = parallel ? remaining : remaining / (7 - wave[from]);
                long taskDeadline = now + Math.min(slice, TimeUnit.MILLISECONDS.toNanos(settings.taskMs()));
                var solved = SolverExecution.runBatch(engine, batch, executor, taskDeadline);
                for (var entry : solved.entrySet()) {
                    int day = entry.getKey();
                    var result = entry.getValue();
                    switch (result.getStatus()) {
                        case INFEASIBLE -> throw new BlockedDay(first, day, waveIndex > 0,
                                "Chưa ghép được các món đáp ứng năng lượng ±3%, dinh dưỡng và lịch ăn. Hãy thử ngày bắt đầu khác hoặc đổi món đã chọn.");
                        case MODEL_INVALID -> throw new OptimizerBusinessException(INTERNAL_SERVER_ERROR,
                                message(first, day, "Mô hình tính thực đơn không hợp lệ."));
                        case FEASIBLE, OPTIMAL -> week[day] = result;
                        default -> throw timeout(first, day);
                    }
                }
            }
            for (int day : wave) {
                var ids = week[day].getSelectedDishes().stream()
                        .map(s -> s.getDish()).filter(d -> MealRepetitionPolicy.restricted(d.getRole()))
                        .map(d -> d.getDishId()).collect(Collectors.toSet());
                calendar.recordSelection(first.plusDays(day), ids);
            }
            if (deadline - System.nanoTime() <= 0) throw timeout(first, wave[0]);
            log.info("Weekly wave={} elapsedMs={}", waveIndex + 1, (System.nanoTime() - waveStart) / 1_000_000);
        }
        return List.of(week);
    }

    private static OptimizerBusinessException timeout(LocalDate first, int day) {
        return new OptimizerBusinessException(SERVICE_UNAVAILABLE, message(first, day, "Đã hết thời gian tính thực đơn. Hãy thử lại hoặc tạo từng ngày."));
    }

    private static final class BlockedDay extends OptimizerBusinessException {
        final int day;
        final boolean retryable;
        BlockedDay(LocalDate first, int day, boolean retryable, String problem) {
            super(UNPROCESSABLE_CONTENT, message(first, day, problem));
            this.day = day;
            this.retryable = retryable;
        }
    }
}
