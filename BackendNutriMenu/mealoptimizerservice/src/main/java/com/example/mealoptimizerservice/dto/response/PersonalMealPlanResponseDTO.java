package com.example.mealoptimizerservice.dto.response;

import java.math.BigDecimal;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

public record PersonalMealPlanResponseDTO(
        String id, String date, long profileVersion, long version, List<Item> items,
        String solverStatus, String dataMode, BigDecimal target, List<String> notes,
        List<Item> skippedItems, Integer rating, String feedback, String createdAt, boolean validationPassed, String changeSignature,
        String planningMode, Integer mainMealCarbsLimitG, Integer snackCarbsLimitG,
        Integer energyPolicyVersion, Integer energyTolerancePct, BigDecimal minEnergyKcal, BigDecimal maxEnergyKcal,
        BigDecimal actualCholesterolMg, BigDecimal actualTotalGl) {

    public record Item(String name, String id, String dishId, String meal, BigDecimal servingMultiplier,
                       boolean locked, boolean completed, Nutrition nutrition, BigDecimal glycemicLoad,
                       BigDecimal cholesterolMg) {}

    public record Summary(Nutrition planned, Nutrition recorded, int recordedCount, int itemCount,
                          Map<String, Nutrition> byMeal) {}

    public Summary getSummary() {
        var eaten = items.stream().filter(Item::completed).toList();
        var byMeal = items.stream().collect(Collectors.groupingBy(Item::meal,
                Collectors.collectingAndThen(Collectors.toList(), PersonalMealPlanResponseDTO::total)));
        return new Summary(total(items), total(eaten), eaten.size(), items.size(), byMeal);
    }

    // Item nutrition already includes the serving multiplier. Preserve unknown quantities.
    public static Nutrition total(List<Item> rows) {
        if (rows.isEmpty()) return null;
        return new Nutrition(sum(rows, Nutrition::energyKcal), sum(rows, Nutrition::netCarbG),
                sum(rows, Nutrition::proteinG), sum(rows, Nutrition::fatG),
                sum(rows, Nutrition::fiberG), sum(rows, Nutrition::sodiumMg));
    }

    private static BigDecimal sum(List<Item> rows, Function<Nutrition, BigDecimal> field) {
        BigDecimal result = BigDecimal.ZERO;
        for (var row : rows) {
            var value = row.nutrition() == null ? null : field.apply(row.nutrition());
            if (value == null) return null;
            result = result.add(value);
        }
        return result;
    }

    public record Nutrition(BigDecimal energyKcal, BigDecimal netCarbG, BigDecimal proteinG,
                            BigDecimal fatG, BigDecimal fiberG, BigDecimal sodiumMg) {}
}
