package com.example.mealoptimizerservice.client;

import com.example.mealoptimizerservice.dto.DishSolverDto;
import com.example.mealoptimizerservice.entity.enums.DishRole;
import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import com.example.mealoptimizerservice.exception.GlobalExceptionHandler;
import com.example.mealoptimizerservice.entity.enums.MealSlot;
import java.util.Set;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class Type2CandidateTest {
    @Test void reportsAllMissingGroupsWithoutCountingDuplicateIds() {
        var starch = DishSolverDto.builder().dishId(1L).role(DishRole.MAIN_STARCH).validMealSlots(Set.of(MealSlot.CatalogSlot.LUNCH, MealSlot.CatalogSlot.DINNER)).build();
        var snack = DishSolverDto.builder().dishId(2L).role(DishRole.SNACK).validMealSlots(Set.of(MealSlot.CatalogSlot.SNACK))
                .minServingX2(1).maxServingX2(3).stepServingX2(1).build();
        assertTrue(snack.fitsType2Slot(MealSlot.BREAKFAST));
        var protein = DishSolverDto.builder().dishId(3L).role(DishRole.PROTEIN_DISH).validMealSlots(Set.of(MealSlot.CatalogSlot.LUNCH, MealSlot.CatalogSlot.DINNER)).build();
        var error = assertThrows(OptimizerBusinessException.class, () ->
                FoodCatalogIntegrationClient.requireMealGroups(List.of(starch, snack, protein, protein, protein),
                        Set.of(MealSlot.BREAKFAST, MealSlot.LUNCH, MealSlot.AFTERNOON_SNACK, MealSlot.DINNER)));
        var response = new GlobalExceptionHandler().handleBusiness(error);
        assertEquals(422, response.getStatusCode().value());
        String reason = response.getBody().getMessage();
        assertTrue(reason.contains("bữa sáng") && reason.contains("món đạm") && reason.contains("món rau") && reason.contains("GI ≤ 55"));
        assertFalse(reason.contains("tinh bột") || reason.contains("bữa phụ"));
    }
}
