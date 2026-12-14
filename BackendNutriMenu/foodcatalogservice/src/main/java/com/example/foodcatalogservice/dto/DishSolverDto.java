package com.example.foodcatalogservice.dto;
import com.example.foodcatalogservice.entity.enums.DishRole;
import com.example.foodcatalogservice.entity.enums.IngredientGroup;
import com.example.foodcatalogservice.entity.enums.MealSlot;
import com.example.foodcatalogservice.entity.enums.PreferenceType;
import lombok.*;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Set;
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
    private Long sourceCarbsX100;
    private Long referenceGlX100;
    private BigDecimal referenceGi;
    // Set only after verifying all source nutrients for the same serving.
    private Long energyX100;
    private Long sodiumX100;
    private Long cholesterolX100;
    private long fruitGramsX100;
    private Long fiberX10;
    private long proteinX10;
    private long fatX10;
    private Long glX10;
    private boolean fiberUnavailable;
    private boolean sodiumUnavailable;
    private boolean cholesterolUnavailable;
    private int minServingX2;
    private int maxServingX2;
    private int stepServingX2;
    private int basePreferenceScore;
    private PreferenceType preference;
    private Long sodiumX10;
    private Long cholesterolX10;
    private BigDecimal standardServingCookedG;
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
