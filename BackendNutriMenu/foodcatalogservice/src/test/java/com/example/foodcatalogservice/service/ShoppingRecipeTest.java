package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.dao.repository.DishRepository;
import com.example.foodcatalogservice.entity.Dish;
import org.junit.jupiter.api.Test;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ShoppingRecipeTest {
    @Test void restrictsArchivedDishesAndOnlyEnrichesPublicRecipes() {
        var repo = mock(DishRepository.class);
        var service = new FoodCatalogService(repo, null, null, null, null, null, null, null, null);
        var ids = List.of(10L, 11L, 12L);
        var own = Dish.builder().id(10L).code("NHOM_2008_GI").createdByUserId(7L)
                .nameVi("Bếp nhà").isActive(false).recipeServings(1).build();
        var other = Dish.builder().id(11L).createdByUserId(9L).build();
        var shared = Dish.builder().id(12L).code("NHOM_2008_GI").nameVi("Khoai lang").build();
        when(repo.findAllById(ids)).thenReturn(List.of(own, other, shared));
        var result = service.shoppingRecipes(7, ids);
        assertEquals(List.of(10L, 12L), result.stream().map(FoodCatalogService.ShoppingRecipe::id).toList());
        assertNull(result.getFirst().cookingIngredients());
        assertNotNull(result.getLast().cookingIngredients());
    }
}
