package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.dao.repository.MealPlanRepository;
import com.example.mealoptimizerservice.dto.request.RepeatConfirmation;
import com.example.mealoptimizerservice.entity.MealPlan;
import com.example.mealoptimizerservice.entity.enums.*;
import com.example.mealoptimizerservice.exception.OptimizerBusinessException;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

import static org.springframework.http.HttpStatus.*;

/** Per-request calendar. Never merge these temporary exclusions into the saved dietary filters. */
final class MealRepetitionPolicy {
    private static final Set<DishRole> ROLES = EnumSet.of(DishRole.PROTEIN_DISH, DishRole.COMPOSITE_DISH, DishRole.SOUP);
    private static final Set<MealItemStatus> STATUSES = EnumSet.of(MealItemStatus.PLANNED, MealItemStatus.COMPLETED, MealItemStatus.MODIFIED);
    private static final DateTimeFormatter DISPLAY = DateTimeFormatter.ofPattern("dd/MM/uuuu");
    private final Map<LocalDate, Set<Long>> calendar;
    private final Map<LocalDate, Set<Long>> completed = new HashMap<>();
    private RepeatConfirmation acceptedPin;

    private MealRepetitionPolicy(Map<LocalDate, Set<Long>> calendar) {
        this.calendar = calendar;
    }

    static MealRepetitionPolicy load(MealPlanRepository repo, long user, LocalDate first, int days) {
        var result = new MealRepetitionPolicy(new HashMap<>());
        for (var plan : repo.findScheduleWithItems(user, first.minusDays(2), first.plusDays(days + 1L))) {
            result.record(plan);
        }
        return result;
    }

    static MealRepetitionPolicy forGeneration(MealPlanRepository repo, long user, LocalDate first, int days, Long pin) {
        return forGeneration(repo, user, first, days, pin, null);
    }

    static MealRepetitionPolicy forGeneration(MealPlanRepository repo, long user, LocalDate first, int days,
                                              Long pin, RepeatConfirmation confirmation) {
        var history = load(repo, user, first, days);
        history.requireVacant(first, days);
        history.around(first).checkSelection(null, pin, confirmation, false);
        history.acceptedPin = confirmation;
        return history;
    }

    MealRepetitionPolicy copy() {
        var copy = new MealRepetitionPolicy(new HashMap<>(calendar));
        copy.completed.putAll(completed);
        copy.acceptedPin = acceptedPin;
        return copy;
    }

    void requireVacant(LocalDate first, int days) {
        for (int i = 0; i < days; i++) {
            var date = first.plusDays(i);
            if (calendar.containsKey(date))
                throw new OptimizerBusinessException(CONFLICT, "Ngày " + date + " đã có thực đơn.");
        }
    }

    void record(MealPlan plan) {
        var date = plan.getPlanDate();
        var ids = new TreeSet<>(calendar.getOrDefault(date, Set.of()));
        var eaten = new HashSet<>(completed.getOrDefault(date, Set.of()));
        for (var item : plan.getItems()) {
            if (Boolean.TRUE.equals(item.getCatalogDish()) && STATUSES.contains(item.getStatus())
                    && ROLES.contains(item.getDishRole()) && item.getDishId() != null) {
                ids.add(item.getDishId());
                if (item.getStatus() == MealItemStatus.COMPLETED) eaten.add(item.getDishId());
            }
        }
        calendar.put(date, Collections.unmodifiableSortedSet(ids));
        completed.put(date, Set.copyOf(eaten));
    }

    static boolean restricted(DishRole role) { return ROLES.contains(role); }

    void recordSelection(LocalDate date, Set<Long> restrictedIds) {
        calendar.put(date, Collections.unmodifiableSortedSet(new TreeSet<>(restrictedIds)));
    }

    Neighbors around(LocalDate date) {
        var dates = new TreeMap<LocalDate, Set<Long>>();
        var ids = new HashSet<Long>();
        for (int offset : new int[]{-2, -1, 1, 2}) {
            var near = date.plusDays(offset);
            var blocked = calendar.getOrDefault(near, Set.of());
            if (!blocked.isEmpty()) dates.put(near, blocked);
            ids.addAll(blocked);
        }
        // Do not remove entries from the calendar. Other days still have to avoid the pinned dish.
        if (acceptedPin != null && acceptedPin.date().equals(date))
            ids.remove(Long.valueOf(acceptedPin.dishId()));
        return new Neighbors(date, Collections.unmodifiableSortedMap(dates), Set.copyOf(ids), Map.copyOf(completed));
    }

    record Neighbors(LocalDate date, SortedMap<LocalDate, Set<Long>> dates, Set<Long> ids,
                     Map<LocalDate, Set<Long>> completed) {
        RepeatConfirmation repeat(Long originalId, Long newId) {
            if (newId == null || permits(originalId, newId)) return null;
            var occurrences = dates.entrySet().stream().filter(e -> e.getValue().contains(newId))
                    .map(e -> new RepeatConfirmation.Occurrence(e.getKey(),
                            completed.getOrDefault(e.getKey(), Set.of()).contains(newId))).toList();
            return new RepeatConfirmation(date, newId.toString(), occurrences);
        }

        void checkSelection(Long originalId, Long newId, RepeatConfirmation confirmation, boolean savingPreview) {
            if (Objects.equals(confirmation, repeat(originalId, newId))) return;
            if (confirmation != null || savingPreview)
                throw new OptimizerBusinessException(CONFLICT,
                        "Lịch ăn hoặc lựa chọn đã thay đổi. Hãy tải lại danh sách món và xác nhận lại.");
            requireAllowed(originalId, newId);
        }

        boolean permits(Long originalId, Long newId) {
            return Objects.equals(originalId, newId) || !ids.contains(newId);
        }

        void requireAllowed(Long originalId, Long newId) {
            if (newId == null || permits(originalId, newId)) return;
            var conflict = dates.entrySet().stream().filter(e -> e.getValue().contains(newId))
                    .findFirst().orElseThrow().getKey();
            throw new OptimizerBusinessException(UNPROCESSABLE_CONTENT, "Món này đã có trong thực đơn ngày "
                    + conflict.format(DISPLAY) + ". Hãy xác nhận ăn lại, chọn món khác hoặc đổi ngày.");
        }
    }
}
