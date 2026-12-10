package com.example.mealoptimizerservice.dto;

import com.example.mealoptimizerservice.entity.enums.*;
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
    private Set<MealSlot> validMealSlots;
    private long caloriesX10;
    private long netCarbX10;
    private Long sourceGlucidX100;
    private Long referenceGlX100;
    private BigDecimal referenceGi;
    private long fiberX10;
    private long proteinX10;
    private long fatX10;
    private long glX10;
    private boolean fiberUnavailable;
    private boolean sodiumUnavailable;
    private boolean cholesterolUnavailable;
    private long sodiumX10;
    private long cholesterolX10;
    private BigDecimal standardServingCookedG;
    private int minServingX2;
    private int maxServingX2;
    private int stepServingX2;
    private int basePreferenceScore;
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
