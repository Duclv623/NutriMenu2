package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.client.MealAccountClient;
import com.example.mealoptimizerservice.dto.response.PersonalMealPlanResponseDTO;
import com.example.mealoptimizerservice.dto.response.PersonalMealPlanResponseDTO.Nutrition;
import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import lombok.RequiredArgsConstructor;
import java.time.LocalDate;
import java.math.BigDecimal;
import java.math.MathContext;
import java.util.*;

@Service
@RequiredArgsConstructor
public class NutritionTrendService {
    private final MealAccountClient accounts;
    private final PersonalMealPlanService meals;

    public record Day(String date, String planId, BigDecimal target, Nutrition planned, Nutrition recorded,
                      int recordedCount, int itemCount) {}
    public record Trends(List<Day> days, int recordedDays, int completeDays, BigDecimal average,
                         List<String> signals, String repeatedDish, int repeatedDays) {}

    public Trends trends(String token, LocalDate end, int days) {
        if (!Set.of(7, 14, 30).contains(days))
            throw new OptimizerBusinessException(HttpStatus.BAD_REQUEST, "Chọn 7, 14 hoặc 30 ngày.");
        var account = accounts.account(token);
        return summarize(meals.inRange(account, end.minusDays(days - 1), end), account.profile(), end, days);
    }

    static Trends summarize(List<PersonalMealPlanResponseDTO> plans, MealAccountClient.Profile profile,
                            LocalDate end, int days) {
        var latest = new HashMap<String, PersonalMealPlanResponseDTO>();
        var newest = Comparator.comparing(PersonalMealPlanResponseDTO::createdAt, Comparator.nullsFirst(String::compareTo))
                .thenComparingLong(PersonalMealPlanResponseDTO::version);
        for (var p : plans) {
            if (!p.items().isEmpty() && Set.of("FEASIBLE", "OPTIMAL", "NOT_RUN").contains(p.solverStatus()))
                latest.merge(p.date(), p, (a,b) -> newest.compare(a,b) < 0 ? b : a);
        }
        var history = new ArrayList<Day>();
        int logged = 0, complete = 0, known = 0;
        BigDecimal sum = BigDecimal.ZERO;
        var repeats = new LinkedHashMap<String, Set<String>>();
        var names = new HashMap<String, String>();
        for (int i = days - 1; i >= 0; i--) {
            String date = end.minusDays(i).toString();
            var p = latest.get(date);
            if (p == null) {
                history.add(new Day(date, null, null, null, null, 0, 0));
                continue;
            }
            var s = p.getSummary();
            history.add(new Day(date, p.id(), p.target() != null && p.target().signum() > 0 ? p.target() : null,
                    s.planned(), s.recorded(), s.recordedCount(), s.itemCount()));
            if (s.recordedCount() > 0) logged++;
            if (s.recordedCount() == s.itemCount()) complete++;
            if (s.recorded() != null && s.recorded().energyKcal() != null) {
                sum = sum.add(s.recorded().energyKcal());
                known++;
            }
            if (i < 7) for (var item : p.items()) {
                if (!item.completed()) continue;
                repeats.computeIfAbsent(item.dishId(), unused -> new HashSet<>()).add(date);
                names.put(item.dishId(), item.name());
            }
        }
        var current = history.getLast();
        var plan = latest.get(end.toString());
        var signals = new ArrayList<String>();
        if (!profile.confirmed()) signals.add("profile");
        if (plan == null) signals.add("no-plan");
        else if (plan.profileVersion() != profile.version()) signals.add("stale");
        else if (current.recordedCount() == 0) signals.add("no-records");
        else if (current.recordedCount() < current.itemCount()) signals.add("partial");
        var recorded = current.recorded();
        if (recorded != null && recorded.energyKcal() != null && current.target() != null
                && recorded.energyKcal().compareTo(current.target()) > 0) signals.add("above-target");
        if (current.recordedCount() > 0 && current.recordedCount() == current.itemCount()) signals.add("all-recorded");
        var n = current.planned();
        if (n != null && (n.energyKcal() == null || n.netCarbG() == null || n.proteinG() == null
                || n.fatG() == null || n.fiberG() == null || n.sodiumMg() == null)) signals.add("unknown");
        String dish = null;
        int max = 0;
        for (var entry : repeats.entrySet()) {
            if (entry.getValue().size() > max) {
                max = entry.getValue().size();
                dish = names.get(entry.getKey());
            }
        }
        if (max >= 3 && dish != null) signals.add("repeat");
        if (signals.isEmpty()) signals.add("start");
        return new Trends(history, logged, complete, known == 0 ? null : sum.divide(BigDecimal.valueOf(known),
                MathContext.DECIMAL64), signals, dish, max);
    }
}
