package com.example.foodcatalogservice.dto.request;

import com.example.foodcatalogservice.entity.enums.CookingMethod;
import com.example.foodcatalogservice.entity.enums.DishRole;
import com.example.foodcatalogservice.entity.enums.MealSlot;
import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.Data;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;

@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class PersonalRecipeRequest {
    @NotBlank @Size(max = 200) private String nameVi;
    @Size(max = 500) private String imageUrl;
    @NotNull private CookingMethod cookingMethod;
    @NotNull private DishRole dishRole;
    @NotBlank @Size(max = 100) private String householdUnitLabel;
    @NotEmpty private Set<@NotNull MealSlot> mealSlots;
    @NotNull @Positive @Digits(integer = 10, fraction = 0) @Max(Integer.MAX_VALUE)
    private BigDecimal recipeServings = BigDecimal.ONE;
    @NotEmpty private List<@NotNull @Valid Item> recipeItems;
    @NotNull private List<@NotBlank String> preparationSteps = List.of();

    public record Item(@NotNull @Positive Long ingredientId,
                       @NotNull @DecimalMin("0.1") @Digits(integer = 8, fraction = 2) BigDecimal rawWeightG,
                       @JsonAlias("isMainIngredient") Boolean mainIngredient) {}
}
