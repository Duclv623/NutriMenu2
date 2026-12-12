package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.dto.response.DishDetailResponse;
import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.entity.DishIngredient;
import com.example.foodcatalogservice.entity.Ingredient;
import com.example.foodcatalogservice.entity.enums.IngredientGroup;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import static org.junit.jupiter.api.Assertions.assertEquals;

class ShoppingIngredientGroupTest {
    @Test
    void returnsTheGroupOfEachIngredientEvenWhenItDiffersFromTheDish() {
        var dish = Dish.builder().nameVi("Cá thu sốt cà").createdByUserId(1L)
                .recipeServings(1).primaryIngredientGroup(IngredientGroup.FISH_SEAFOOD).build();
        for (var group : IngredientGroup.values()) {
            var ingredient = Ingredient.builder().id(7L).nameVi("Thành phần").ingredientGroup(group).build();
            dish.getIngredients().clear();
            dish.getIngredients().add(DishIngredient.builder().dish(dish).ingredient(ingredient)
                    .rawWeightG(BigDecimal.TEN).build());
            assertEquals(group, DishDetailResponse.fromEntity(dish, true)
                    .getRecipeBreakdown().get(0).getIngredientGroup());
        }
    }
}
