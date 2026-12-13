package com.example.mealoptimizerservice.solver;

import com.example.mealoptimizerservice.dto.DishSolverDto;
import com.example.mealoptimizerservice.entity.MealSlotTemplate;
import com.example.mealoptimizerservice.entity.SolverWeightProfile;
import com.example.mealoptimizerservice.entity.enums.*;
import com.google.ortools.Loader;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class MealAssignmentSolverTest {
    @BeforeAll
    static void loadNativeSolver() { Loader.loadNativeLibraries(); }

    private DishSolverDto dish(long id, DishRole role, int calories, int carb, MealSlot... slots) {
        return DishSolverDto.builder().dishId(id).nameVi("Dish " + id).role(role)
                .ingredientGroup(IngredientGroup.MIXED).validMealSlots(Set.of(slots))
                .caloriesX10(calories * 10L).netCarbX10(carb * 10L).sourceGlucidX100(carb * 100L)
                .energyX100(calories * 100L).proteinX10(80L).fatX10(30L).fiberX10(25L)
                .sodiumX100(100L).cholesterolX100(100L).sodiumX10(10L).cholesterolX10(10L).glX10(carb * 5L)
                .referenceGi(BigDecimal.valueOf(50)).referenceGlX100(carb * 50L)
                .minServingX2(2).maxServingX2(2).stepServingX2(2).build();
    }

    private CpSatMealOptimizationEngine.SolverInputContext context(boolean combined, boolean breakfast) {
        var candidates = new ArrayList<DishSolverDto>();
        if (breakfast) candidates.add(dish(1, DishRole.COMPOSITE_DISH, 320, 30, MealSlot.BREAKFAST));
        for (int i = 0; i < 2; i++) {
            candidates.add(dish(2 + i * 3, DishRole.MAIN_STARCH, 150, 25, MealSlot.LUNCH, MealSlot.DINNER));
            candidates.add(dish(3 + i * 3, DishRole.PROTEIN_DISH, 200, 1, MealSlot.LUNCH, MealSlot.DINNER));
            candidates.add(dish(4 + i * 3, DishRole.VEGGIE_DISH, 100, 5, MealSlot.LUNCH, MealSlot.DINNER));
        }
        candidates.add(dish(8, DishRole.SNACK, 100, 15, MealSlot.SNACK));
        var slots = List.of(MealSlot.BREAKFAST, MealSlot.LUNCH, MealSlot.SNACK, MealSlot.DINNER).stream()
                .map(slot -> MealSlotTemplate.builder().mealSlot(slot)
                        .calorieRatioPct(BigDecimal.valueOf(slot == MealSlot.SNACK ? 10 : 30))
                        .allowCompositeDish(slot == MealSlot.BREAKFAST)
                        .reqSnack(slot == MealSlot.SNACK ? 1 : 0)
                        .reqMainStarch(slot == MealSlot.LUNCH || slot == MealSlot.DINNER ? 1 : 0)
                        .reqProteinDish(slot == MealSlot.LUNCH || slot == MealSlot.DINNER ? 1 : 0)
                        .reqVeggieDish(slot == MealSlot.LUNCH || slot == MealSlot.DINNER ? 1 : 0)
                        .minNetCarbG(BigDecimal.ZERO)
                        .maxNetCarbG(BigDecimal.valueOf(60)).maxGl(BigDecimal.valueOf(40)).build()).toList();
        return CpSatMealOptimizationEngine.SolverInputContext.builder()
                .targetCaloriesKcal(BigDecimal.valueOf(1400)).targetNetCarbG(BigDecimal.valueOf(150))
                .targetProteinG(BigDecimal.valueOf(80)).targetFatG(BigDecimal.valueOf(45))
                .combinedType2(combined)
                .activeSlots(slots).candidates(candidates).weightProfile(SolverWeightProfile.builder().build()).build();
    }

    @Test
    void generatesFourMealsWithoutMovingLunchDishesToBreakfast() {
        for (boolean combined : List.of(false, true)) {
            var result = new CpSatMealOptimizationEngine().solveOptimalMealPlan(context(combined, true));
            assertTrue(Set.of(SolverRunStatus.OPTIMAL, SolverRunStatus.FEASIBLE).contains(result.getStatus()));
            assertEquals(8, result.getSelectedDishes().size());
            for (var selected : result.getSelectedDishes()) {
                assertTrue(selected.getDish().getValidMealSlots().contains(selected.getMealSlot()));
                if (selected.getMealSlot() == MealSlot.BREAKFAST)
                    assertEquals(DishRole.COMPOSITE_DISH, selected.getDish().getRole());
            }
            assertEquals(1, result.getSelectedDishes().stream().filter(row -> row.getMealSlot() == MealSlot.BREAKFAST).count());
            assertEquals(1, result.getSelectedDishes().stream().filter(row -> row.getMealSlot() == MealSlot.SNACK).count());
        }
    }

    @Test
    void combinedBreakfastReservesFullGlucidWhenNoLoadIsAvailable() {
        var input = context(true, true);
        var breakfast = input.getActiveSlots().getFirst();
        breakfast.setMinNetCarbG(BigDecimal.valueOf(30));
        breakfast.setMaxGl(BigDecimal.valueOf(24));
        var dish = input.getCandidates().getFirst();
        dish.setReferenceGi(null);
        dish.setReferenceGlX100(null);
        var result = new CpSatMealOptimizationEngine().solveOptimalMealPlan(input);
        assertEquals(SolverRunStatus.INFEASIBLE, result.getStatus());
    }

    @Test
    void missingBreakfastCandidatesDoesNotBorrowLunchOrSnackDishes() {
        var result = new CpSatMealOptimizationEngine().solveOptimalMealPlan(context(true, false));
        assertEquals(SolverRunStatus.INFEASIBLE, result.getStatus());
    }
}
