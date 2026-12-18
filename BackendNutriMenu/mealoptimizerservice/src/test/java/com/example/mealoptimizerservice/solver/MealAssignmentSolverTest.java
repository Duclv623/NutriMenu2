package com.example.mealoptimizerservice.solver;

import com.example.mealoptimizerservice.dto.DishSolverDto;
import com.example.mealoptimizerservice.entity.MealSlotTemplate;
import com.example.mealoptimizerservice.entity.SolverWeightProfile;
import com.example.mealoptimizerservice.entity.enums.*;
import com.google.ortools.Loader;
import com.google.ortools.sat.CpModel;
import com.google.ortools.sat.CpSolver;
import com.google.ortools.sat.CpSolverSolutionCallback;
import com.google.ortools.sat.CpSolverStatus;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.params.provider.CsvSource;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import com.example.mealoptimizerservice.config.WeeklySettings;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MealAssignmentSolverTest {
    @BeforeAll
    static void loadNativeSolver() { Loader.loadNativeLibraries(); }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void weeklySearchStopsOnlyAfterBothTheNormalBudgetAndASolution(boolean solutionFirst) {
        var solver = mock(CpSolver.class);
        var model = new CpModel();
        var search = new WeeklySearch(new WeeklySettings(WeeklySettings.Strategy.PARALLEL, 3, 700, 3000, 8000, 10000, 15000));
        when(solver.solve(eq(model), any(CpSolverSolutionCallback.class))).thenAnswer(call -> {
            if (solutionFirst) search.incumbent(50, 100, 100, 0);
            else search.timer(true);
            verify(solver, never()).stopSearch();
            if (solutionFirst) search.timer(true);
            else search.incumbent(50, 100, 100, 0);
            verify(solver).stopSearch();
            return CpSolverStatus.FEASIBLE;
        });
        assertEquals(CpSolverStatus.FEASIBLE, search.solve(solver, model, model.newConstant(100), 100, model.newConstant(0)));
    }

    @ParameterizedTest
    @ValueSource(longs = {228294, 232906, 228293, 232907, 235212})
    void timedStopRechecksTheCurrentRoundedEnergyAndDislikes(long energy) {
        var solver = mock(CpSolver.class);
        var model = new CpModel();
        var search = new WeeklySearch(new WeeklySettings(WeeklySettings.Strategy.PARALLEL_EARLY_STOP,
                3, 700, 3000, 8000, 10000, 15000));
        when(solver.solve(eq(model), any(CpSolverSolutionCallback.class))).thenAnswer(call -> {
            search.incumbent(80, energy, 230600, 0);
            verify(solver, never()).stopSearch();
            search.timer(false);
            if (Math.abs(energy - 230600) > 2306) {
                verify(solver, never()).stopSearch();
                search.incumbent(1000, 230600, 230600, 1);
                verify(solver, never()).stopSearch();
                search.incumbent(1200, 230600, 230600, 0);
            }
            verify(solver).stopSearch();
            assertEquals("early", search.reason());
            assertEquals(80L, search.firstMs());
            return CpSolverStatus.FEASIBLE;
        });
        search.solve(solver, model, model.newConstant(energy), 230600, model.newConstant(0));
    }

    @Test void laterDislikedIncumbentReplacesEarlierGoodOneBeforeAlarm() {
        var solver = mock(CpSolver.class);
        var model = new CpModel();
        var search = new WeeklySearch(new WeeklySettings(WeeklySettings.Strategy.PARALLEL_EARLY_STOP,
                3, 700, 3000, 8000, 10000, 15000));
        when(solver.solve(eq(model), any(CpSolverSolutionCallback.class))).thenAnswer(call -> {
            search.incumbent(80, 230600, 230600, 0);
            search.incumbent(100, 230600, 230600, 1);
            search.timer(false);
            verify(solver, never()).stopSearch();
            search.timer(true);
            verify(solver).stopSearch();
            assertEquals("normal", search.reason());
            return CpSolverStatus.FEASIBLE;
        });
        search.solve(solver, model, model.newConstant(230600), 230600, model.newConstant(1));
    }

    @Test
    void nativeSolverKeepsTheFirstSolutionFoundDuringExtraTime() {
        var model = new CpModel();
        var pick = model.newBoolVar("pick");
        model.addEquality(pick, 1);
        var solver = new CpSolver();
        solver.getParameters().setCpModelPresolve(false).setMaxTimeInSeconds(1);
        var search = new WeeklySearch(new WeeklySettings(WeeklySettings.Strategy.PARALLEL, 3, 700, 3000, 8000, 10000, 15000));
        search.timer(true);
        var status = search.solve(solver, model, pick, 1, model.newConstant(0));
        assertTrue(status == CpSolverStatus.FEASIBLE || status == CpSolverStatus.OPTIMAL);
        assertTrue(solver.booleanValue(pick));
    }

    private DishSolverDto dish(long id, DishRole role, int calories, int carb, MealSlot... slots) {
        return DishSolverDto.builder().dishId(id).nameVi("Dish " + id).role(role)
                .ingredientGroup(IngredientGroup.MIXED).validMealSlots(java.util.Arrays.stream(slots)
                        .map(MealSlot::catalogSlot).collect(java.util.stream.Collectors.toSet()))
                .caloriesX10(calories * 10L).netCarbX10(carb * 10L).sourceCarbsX100(carb * 100L)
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
        candidates.add(dish(8, DishRole.SNACK, 140, 15, MealSlot.AFTERNOON_SNACK));
        var slots = List.of(MealSlot.BREAKFAST, MealSlot.LUNCH, MealSlot.AFTERNOON_SNACK, MealSlot.DINNER).stream()
                .map(slot -> MealSlotTemplate.builder().mealSlot(slot)
                        .calorieRatioPct(BigDecimal.valueOf(slot == MealSlot.AFTERNOON_SNACK ? 10 : 30))
                        .allowCompositeDish(slot == MealSlot.BREAKFAST)
                        .reqSnack(slot == MealSlot.AFTERNOON_SNACK ? 1 : 0)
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
    void personalPlansOnlyPenalizeFiberOutsideTwentyToThirtyGrams() {
        double baseline = scoreWithDailyFiberX10(200);
        assertEquals(baseline, scoreWithDailyFiberX10(275), 0.001);
        assertEquals(baseline, scoreWithDailyFiberX10(300), 0.001);
        assertTrue(scoreWithDailyFiberX10(199) > baseline);
        assertTrue(scoreWithDailyFiberX10(301) > baseline);
    }

    private double scoreWithDailyFiberX10(long fiberX10) {
        var input = context(true, true);
        // Put the day's fiber in the single mandatory breakfast dish to vary only this total.
        input.getCandidates().forEach(dish -> dish.setFiberX10(0L));
        input.getCandidates().getFirst().setFiberX10(fiberX10);
        var result = new CpSatMealOptimizationEngine().solveOptimalMealPlan(input);
        assertEquals(SolverRunStatus.OPTIMAL, result.getStatus());
        return result.getBreakdown().getObjectiveValue();
    }

    @Test
    void mealSharesAreSoftAndBasedOnTheSavedTotal() {
        var solver = new CpSatMealOptimizationEngine();
        var input = context(true, true);
        input.setTargetCaloriesKcal(BigDecimal.valueOf(1420));
        // Keep the same 1400 kcal and nutrients while moving energy from breakfast to lunch and dinner.
        double baseline = 0;
        for (int breakfast : new int[]{420, 280, 252, 238}) {
            for (var d : input.getCandidates()) {
                int kcal = switch (d.getRole()) {
                    case COMPOSITE_DISH -> breakfast;
                    case PROTEIN_DISH -> (1400 - breakfast - 140) / 2 - 250;
                    default -> (int) (d.getCaloriesX10() / 10);
                };
                d.setCaloriesX10(kcal * 10L);
                d.setEnergyX100(kcal * 100L);
            }
            var result = solver.solveOptimalMealPlan(input);
            assertEquals(SolverRunStatus.OPTIMAL, result.getStatus());
            double score = result.getBreakdown().getObjectiveValue();
            if (breakfast == 420) baseline = score;
            // 17% is permitted, with the 14 kcal below 18% charged at the daily weight.
            assertEquals(baseline + (breakfast == 238 ? 14 * 20 * input.getWeightProfile().getWeightCalorieDeviation() : 0), score, 0.001);
        }
    }

    @ParameterizedTest
    @CsvSource({"LOW,50,60", "MEDIUM,40,50", "HIGH,30,40"})
    void carbohydratePenaltyUsesTheSelectedBandAndSavedDay(EnergyBand band, int min, int max) {
        var input = context(true, true);
        input.setEnergyBand(band);
        var solver = new CpSatMealOptimizationEngine();
        // Keep the same 1,400 kcal and other nutrients. Match the gram target to
        // the measured carbs so the only changing penalty is the percentage range.
        input.getCandidates().forEach(d -> d.setNetCarbX10(0));
        var breakfast = input.getCandidates().getFirst();
        breakfast.setCaloriesX10(3600);
        breakfast.setEnergyX100(36000L);
        double base = 0;
        for (int pct : new int[]{min, max, min - 1, max + 1}) {
            breakfast.setNetCarbX10(35L * pct);
            input.setTargetNetCarbG(BigDecimal.valueOf(35L * pct, 1));
            var result = solver.solveOptimalMealPlan(input);
            assertEquals(SolverRunStatus.OPTIMAL, result.getStatus());
            double score = result.getBreakdown().getObjectiveValue();
            if (pct == min) base = score;
            long penalty = pct < min || pct > max ? 14 * 20 * input.getWeightProfile().getWeightCarbDeviation() : 0;
            assertEquals(base + penalty, score, 0.001);
        }
    }

    @Test
    void aRepeatedStarchIsPenalizedTwiceRegardlessOfPortionSize() {
        var input = context(true, true);
        var solver = new CpSatMealOptimizationEngine();
        input.getCandidates().removeIf(d -> d.getDishId() == 5L);
        var starch = input.getCandidates().get(1);
        starch.setMinServingX2(1);
        starch.setMaxServingX2(1);
        starch.setStepServingX2(1);
        starch.setCaloriesX10(3000);
        starch.setEnergyX100(30000L);
        double base = solver.solveOptimalMealPlan(input).getBreakdown().getObjectiveValue();
        starch.setPreference(DishSolverDto.Preference.DISLIKE);
        var result = solver.solveOptimalMealPlan(input);
        assertEquals(SolverRunStatus.OPTIMAL, result.getStatus());
        assertEquals(2 * 300 * input.getWeightProfile().getWeightPreferenceBonus(),
                result.getBreakdown().getObjectiveValue() - base, 0.001);
    }

    @Test
    void generatesFourMealsWithoutMovingLunchDishesToBreakfast() {
        for (boolean combined : List.of(false, true)) {
            var result = new CpSatMealOptimizationEngine().solveOptimalMealPlan(context(combined, true));
            assertTrue(Set.of(SolverRunStatus.OPTIMAL, SolverRunStatus.FEASIBLE).contains(result.getStatus()));
            assertEquals(8, result.getSelectedDishes().size());
            for (var selected : result.getSelectedDishes()) {
                assertTrue(selected.getDish().getValidMealSlots().contains(selected.getMealSlot().catalogSlot()));
                if (selected.getMealSlot() == MealSlot.BREAKFAST)
                    assertEquals(DishRole.COMPOSITE_DISH, selected.getDish().getRole());
            }
            assertEquals(1, result.getSelectedDishes().stream().filter(row -> row.getMealSlot() == MealSlot.BREAKFAST).count());
            assertEquals(1, result.getSelectedDishes().stream().filter(row -> row.getMealSlot() == MealSlot.AFTERNOON_SNACK).count());
        }
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 1, 2, 3})
    void breakfastSideIsOptionalAndCappedAtOneServing(int halves) {
        var input = context(true, true);
        var side = dish(9, DishRole.SNACK, 120, 6, MealSlot.AFTERNOON_SNACK);
        side.setMinServingX2(1);
        side.setMaxServingX2(3);
        side.setStepServingX2(1);
        input.getCandidates().add(side);
        input.setFixedServingsBySlot(Map.of(MealSlot.AFTERNOON_SNACK, Map.of(8L, 2)));
        // Each 60 kcal increment exceeds the 3% tolerance, forcing the requested amount.
        input.setTargetCaloriesKcal(BigDecimal.valueOf(1360 + halves * 60));
        var result = new CpSatMealOptimizationEngine().solveOptimalMealPlan(input);
        if (halves == 3) {
            assertEquals(SolverRunStatus.INFEASIBLE, result.getStatus());
            return;
        }
        assertEquals(SolverRunStatus.OPTIMAL, result.getStatus());
        var breakfast = result.getSelectedDishes().stream()
                .filter(p -> p.getMealSlot() == MealSlot.BREAKFAST).toList();
        assertEquals(halves == 0 ? 1 : 2, breakfast.size());
        assertTrue(breakfast.stream().anyMatch(p -> p.getDish().getDishId() == 1L && p.getServingScaledX2() == 2));
        if (halves > 0) assertTrue(breakfast.stream()
                .anyMatch(p -> p.getDish() == side && p.getServingScaledX2() == halves));
    }

    @Test
    void aSnackCannotBeUsedTwiceOrReplaceTheCompositeDish() {
        var input = context(true, true);
        input.setTargetCaloriesKcal(BigDecimal.valueOf(1500));
        var solver = new CpSatMealOptimizationEngine();
        assertEquals(SolverRunStatus.INFEASIBLE, solver.solveOptimalMealPlan(input).getStatus());
        input.getCandidates().removeFirst();
        input.getCandidates().add(dish(9, DishRole.SNACK, 460, 20, MealSlot.AFTERNOON_SNACK));
        assertEquals(SolverRunStatus.INFEASIBLE, solver.solveOptimalMealPlan(input).getStatus());
    }

    @Test
    void noSideWinsWhenNutritionAndEnergyTieEvenWithAPopularSnack() {
        var input = context(true, true);
        input.setTargetCaloriesKcal(BigDecimal.valueOf(1360));
        input.setFixedServingsBySlot(Map.of(MealSlot.AFTERNOON_SNACK, Map.of(8L, 2)));
        var side = dish(9, DishRole.SNACK, 100, 0, MealSlot.AFTERNOON_SNACK);
        side.setBasePreferenceScore(100);
        side.setProteinX10(0L);
        side.setFatX10(0L);
        side.setFiberX10(0L);
        input.getCandidates().add(side);
        input.getCandidates().add(dish(10, DishRole.COMPOSITE_DISH, 220, 30, MealSlot.BREAKFAST));
        var result = new CpSatMealOptimizationEngine().solveOptimalMealPlan(input);
        assertEquals(SolverRunStatus.OPTIMAL, result.getStatus());
        assertEquals(List.of(1L), result.getSelectedDishes().stream()
                .filter(p -> p.getMealSlot() == MealSlot.BREAKFAST).map(p -> p.getDish().getDishId()).toList());
    }

    @Test
    void simulationUsesAnExclusiveSodiumLimit() {
        var input = context(false, true);
        var solver = new CpSatMealOptimizationEngine();
        var snack = input.getCandidates().getLast();
        snack.setSodiumX10(19_929L);
        assertEquals(SolverRunStatus.OPTIMAL, solver.solveOptimalMealPlan(input).getStatus());

        snack.setSodiumX10(19_930L);
        assertEquals(SolverRunStatus.INFEASIBLE, solver.solveOptimalMealPlan(input).getStatus());
        input.setMaxDailySodiumMg(null);
        assertEquals(SolverRunStatus.INFEASIBLE, solver.solveOptimalMealPlan(input).getStatus());

        input.setMaxDailySodiumMg(new BigDecimal("2000.01"));
        assertEquals(SolverRunStatus.OPTIMAL, solver.solveOptimalMealPlan(input).getStatus());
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
