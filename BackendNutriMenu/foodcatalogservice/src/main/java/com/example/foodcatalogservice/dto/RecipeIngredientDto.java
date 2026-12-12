package com.example.foodcatalogservice.dto;
import com.example.foodcatalogservice.entity.enums.IngredientGroup;
import lombok.*;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RecipeIngredientDto {
    private Long ingredientId;
    private String ingredientNameVi;
    private IngredientGroup ingredientGroup;
    private String sourceAmountText;
    private BigDecimal rawWeightG;
    private BigDecimal recipeWeightG;
    private BigDecimal appliedYieldFactor;
    private BigDecimal cookedWeightG;
    private boolean isMainIngredient;
}
