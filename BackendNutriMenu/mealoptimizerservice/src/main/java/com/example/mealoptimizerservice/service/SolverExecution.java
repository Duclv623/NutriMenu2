package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import com.example.mealoptimizerservice.solver.CpSatMealOptimizationEngine;
import com.example.mealoptimizerservice.solver.CpSatMealOptimizationEngine.SolverExecutionResult;
import com.example.mealoptimizerservice.solver.CpSatMealOptimizationEngine.SolverInputContext;
import com.example.mealoptimizerservice.entity.enums.SolverRunStatus;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import java.util.*;
import java.util.concurrent.*;

@Slf4j
final class SolverExecution {
    private SolverExecution() {}

    private record CompletedDay(SolverExecutionResult result, long queueMs) {}

    static SolverExecutionResult run(CpSatMealOptimizationEngine engine,
            SolverInputContext input, ThreadPoolTaskExecutor executor) {
        return runBatch(engine, Map.of(0, input), executor, System.nanoTime() + TimeUnit.SECONDS.toNanos(5)).get(0);
    }

    /** Called by the request thread. No worker waits for another job from the same pool. */
    static Map<Integer, SolverExecutionResult> runBatch(CpSatMealOptimizationEngine engine,
            Map<Integer, SolverInputContext> batch, ThreadPoolTaskExecutor executor, long deadline) {
        var done = new LinkedBlockingQueue<FutureTask<CompletedDay>>();
        var jobs = new HashMap<FutureTask<CompletedDay>, Integer>();
        var results = new HashMap<Integer, SolverExecutionResult>();
        int day = batch.keySet().iterator().next();
        try {
            for (var entry : batch.entrySet()) {
                day = entry.getKey();
                var input = entry.getValue();
                long queuedAt = System.nanoTime();
                if (deadline - queuedAt <= 0) throw new TimeoutException();
                var task = new FutureTask<CompletedDay>(() -> {
                    long queueMs = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - queuedAt);
                    return new CompletedDay(engine.solveOptimalMealPlan(input, deadline), queueMs);
                }) {
                    @Override protected void done() { done.add(this); }
                };
                jobs.put(task, day);
                executor.execute(task);
            }
            while (!jobs.isEmpty()) {
                var finished = done.poll(deadline - System.nanoTime(), TimeUnit.NANOSECONDS);
                if (finished == null) {
                    day = Collections.min(jobs.values());
                    throw new TimeoutException();
                }
                day = jobs.remove(finished);
                var completed = finished.get();
                var result = completed.result();
                if (deadline - System.nanoTime() <= 0) throw new TimeoutException();
                var search = batch.get(day).getWeeklySearch();
                if (search != null) log.info("Weekly day={} queueMs={} firstMs={} solveMs={} stop={}",
                        day + 1, completed.queueMs(), search.firstMs(), result.getBreakdown().getSolveTimeMs(), search.reason());
                results.put(day, result);
                if (result.getStatus() == SolverRunStatus.INFEASIBLE
                        || result.getStatus() == SolverRunStatus.MODEL_INVALID) break;
            }
            return results;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable(batch, day, "Yêu cầu tính thực đơn bị ngắt.");
        } catch (TimeoutException e) {
            log.warn("Solver deadline reached, active={}, queued={}", executor.getActiveCount(),
                    executor.getThreadPoolExecutor().getQueue().size());
            throw unavailable(batch, day, "Đã hết thời gian tính thực đơn. Hãy thử lại sau hoặc tạo từng ngày.");
        } catch (RejectedExecutionException | CancellationException e) {
            throw unavailable(batch, day, "Hệ thống đang bận. Hãy thử lại sau ít phút.");
        } catch (ExecutionException e) {
            if (e.getCause() instanceof CancellationException)
                throw unavailable(batch, day, "Đã hết thời gian tính thực đơn. Hãy thử lại sau hoặc tạo từng ngày.");
            if (e.getCause() instanceof OptimizerBusinessException problem) throw problem;
            throw new IllegalStateException("Solver failed", e.getCause());
        } finally {
            jobs.forEach((task, index) -> {
                var search = batch.get(index).getWeeklySearch();
                if (search != null) search.cancel();
                task.cancel(true);
                executor.getThreadPoolExecutor().remove(task);
            });
        }
    }

    private static OptimizerBusinessException unavailable(Map<Integer, SolverInputContext> batch, int index, String message) {
        var date = batch.get(index).getWeeklyDate();
        if (date != null) message = WeeklyPlanner.message(date.minusDays(index), index, message);
        return new OptimizerBusinessException(HttpStatus.SERVICE_UNAVAILABLE, message);
    }
}
