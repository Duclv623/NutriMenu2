package com.example.mealoptimizerservice.dto;

import com.example.mealoptimizerservice.entity.enums.*;
import com.fasterxml.jackson.annotation.JsonAlias;
import lombok.*;
import java.math.BigDecimal;
import java.util.*;

// --- DTO giao tiếp với Food Catalog Service ---
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DishSolverDto {
    private Long dishId;
    private String code;
    private String nameVi;
    private DishRole role;
    private IngredientGroup ingredientGroup;
    private Set<MealSlot.CatalogSlot> validMealSlots;
    private long caloriesX10;
    private long netCarbX10;
    @JsonAlias("sourceGlucidX100")
    private Long sourceCarbsX100;
    private Long referenceGlX100;
    private BigDecimal referenceGi;

    public boolean fitsType2Slot(MealSlot slot) {
        // A breakfast side comes from the regular snack pool. Its catalog slot stays SNACK.
        if (slot == MealSlot.BREAKFAST && role == DishRole.SNACK) {
            return validMealSlots != null && validMealSlots.contains(MealSlot.CatalogSlot.SNACK)
                    && (allowsPortion(1) || allowsPortion(2));
        }
        if (validMealSlots == null || !validMealSlots.contains(slot.catalogSlot())) return false;
        return switch (slot.catalogSlot()) {
            case BREAKFAST -> role == DishRole.COMPOSITE_DISH && allowsPortion(2);
            case SNACK -> role == DishRole.SNACK;
            case LUNCH, DINNER -> role == DishRole.MAIN_STARCH || role == DishRole.PROTEIN_DISH
                    || role == DishRole.VEGGIE_DISH || role == DishRole.SOUP;
        };
    }

    public boolean allowsPortion(int halfServings) {
        return halfServings >= minServingX2 && halfServings <= maxServingX2
                && stepServingX2 > 0 && halfServings % stepServingX2 == 0;
    }

    public boolean allowsType2Portion(MealSlot slot, int halfServings) {
        if (!fitsType2Slot(slot) || !allowsPortion(halfServings)) return false;
        if (slot != MealSlot.BREAKFAST) return true;
        return halfServings == 2 || (role == DishRole.SNACK && halfServings == 1);
    }

    // Set only after verifying all source nutrients for the same serving.
    public boolean supportsType2(BigDecimal maxGi) {
        return dishId != null && role != null && minServingX2 > 0 && maxServingX2 >= minServingX2
                && stepServingX2 > 0 && validMealSlots != null && !validMealSlots.isEmpty()
                && sourceCarbsX100 != null && sourceCarbsX100 >= 0
                && referenceGi != null && referenceGi.signum() >= 0
                && referenceGi.compareTo(maxGi.min(BigDecimal.valueOf(55))) <= 0
                && referenceGlX100 != null && referenceGlX100 >= 0
                && energyX100 != null && energyX100 > 0 && sodiumX100 != null && sodiumX100 >= 0
                && cholesterolX100 != null && cholesterolX100 >= 0
                && proteinX10 != null && proteinX10 >= 0 && fatX10 != null && fatX10 >= 0
                && fiberX10 != null && fiberX10 >= 0 && !fiberUnavailable && !sodiumUnavailable && !cholesterolUnavailable;
    }

    private Long energyX100;
    public BigDecimal exactEnergy(int halfServings) {
        return BigDecimal.valueOf(energyX100).multiply(BigDecimal.valueOf(halfServings))
                .divide(BigDecimal.valueOf(200));
    }
    private Long sodiumX100;
    private Long cholesterolX100;
    private long fruitGramsX100;
    private Long fiberX10;
    private Long proteinX10;
    private Long fatX10;
    private Long glX10;
    private boolean fiberUnavailable;
    private boolean sodiumUnavailable;
    private boolean cholesterolUnavailable;
    private Long sodiumX10;
    private Long cholesterolX10;
    private BigDecimal standardServingCookedG;
    private int minServingX2;
    private int maxServingX2;
    private int stepServingX2;
    private int basePreferenceScore;
    public enum Preference { FAVORITE, DISLIKE }
    private Preference preference;

    public int preferenceScore(int noise) {
        int base = Math.max(10, basePreferenceScore + noise);
        return base + (preference == Preference.FAVORITE ? 150 : preference == Preference.DISLIKE ? -300 : 0);
    }
    private String householdUnitLabel;
    private Map<Long, RawIngredientNeedDto> rawIngredientsPerServing;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class RawIngredientNeedDto {
        private Long ingredientId;
        private String ingredientNameVi;
        private IngredientGroup group;
        private BigDecimal rawWeightG;
    }
}
