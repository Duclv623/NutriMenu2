package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.client.FoodCatalogIntegrationClient;
import com.example.mealoptimizerservice.dao.repository.*;
import com.example.mealoptimizerservice.dto.DishSolverDto;
import com.example.mealoptimizerservice.dto.request.*;
import com.example.mealoptimizerservice.entity.*;
import com.example.mealoptimizerservice.entity.enums.*;
import com.example.mealoptimizerservice.exception.OptimizerBusinessException;
import com.example.mealoptimizerservice.solver.CpSatMealOptimizationEngine;
import com.google.ortools.Loader;
import org.junit.jupiter.api.*;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

import static com.example.mealoptimizerservice.entity.enums.DishRole.*;
import static com.example.mealoptimizerservice.entity.enums.MealSlot.BREAKFAST;
import static com.example.mealoptimizerservice.entity.enums.MealSlot.LUNCH;
import static com.example.mealoptimizerservice.entity.enums.MealSlot.DINNER;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class Type2SolverTest {
    private final MealPlanRepository plans = mock(MealPlanRepository.class);
    private final MealSlotTemplateRepository templates = mock(MealSlotTemplateRepository.class);
    private final SolverWeightProfileRepository weights = mock(SolverWeightProfileRepository.class);
    private final FoodCatalogIntegrationClient catalog = mock(FoodCatalogIntegrationClient.class);
    private final ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
    private final CpSatMealOptimizationEngine engine = new CpSatMealOptimizationEngine();
    private final MealOptimizerService optimizer = new MealOptimizerService(weights, templates, plans,
            mock(SolverAuditLogRepository.class), catalog, engine, executor);
    private final GenerateDailyMealRequest day = GenerateDailyMealRequest.builder()
            .planDate(LocalDate.of(2030, 1, 1)).generalReference(true).combinedType2(true)
            .enableRandomPerturbation(false).includeDishId(2L).sourceProfileVersion(1L).build();
    private final List<DishSolverDto> dishes = new ArrayList<>();

    @BeforeAll static void loadSolver() { Loader.loadNativeLibraries(); }

    private static DishSolverDto dish(long id, DishRole role) {
        return DishSolverDto.builder().dishId(id).code("test-" + id).nameVi("Món " + id).role(role)
                .validMealSlots(role == SNACK ? EnumSet.of(MealSlot.SNACK) : EnumSet.of(LUNCH, DINNER))
                .caloriesX10(1600).energyX100(16000L).netCarbX10(220).sourceGlucidX100(2200L)
                .proteinX10(70L).fatX10(49L).fiberX10(22L).referenceGi(BigDecimal.valueOf(50))
                .referenceGlX100(800L).sodiumX100(0L).cholesterolX100(0L)
                .minServingX2(2).maxServingX2(2).stepServingX2(1).build();
    }

    @BeforeEach void setup() {
        executor.initialize();
        dishes.add(dish(1, MAIN_STARCH));
        dishes.add(dish(2, SNACK));
        for (long id = 3; id < 6; id++) dishes.add(dish(id, VEGGIE_DISH));
        for (long id = 6; id < 16; id++) dishes.add(dish(id, PROTEIN_DISH));
        for (long id = 16; id < 19; id++) dishes.add(DishSolverDto.builder().dishId(id).code("breakfast-" + id).nameVi("Bữa sáng " + id).role(COMPOSITE_DISH)
                .minServingX2(2).maxServingX2(2).stepServingX2(1).sodiumX100(0L).cholesterolX100(0L).referenceGi(BigDecimal.valueOf(50))
                .validMealSlots(EnumSet.of(BREAKFAST)).caloriesX10(4800).energyX100(48000L)
                .referenceGlX100(2400L).netCarbX10(660).sourceGlucidX100(6600L)
                .fiberX10(66L).proteinX10(210L).fatX10(147L).build());
        var slots = List.of(BREAKFAST, LUNCH, MealSlot.SNACK, DINNER).stream()
                .map(slot -> MealSlotTemplate.builder().mealSlot(slot)
                        .calorieRatioPct(BigDecimal.valueOf(slot == MealSlot.SNACK ? 10 : 30)).build()).toList();
        when(templates.findByTemplateCodeOrderByIdAsc("STANDARD_4_MEALS")).thenReturn(slots);
        when(weights.findFirstByIsDefaultTrue()).thenReturn(Optional.of(SolverWeightProfile.builder().build()));
        when(catalog.combinedType2Candidates(eq(7L), any(), anySet(), anySet(), anySet(), eq(false)))
                .thenAnswer(call -> {
                    Set<Long> excluded = call.getArgument(3);
                    return dishes.stream().filter(d -> !excluded.contains(d.getDishId())).toList();
                });
        when(plans.saveAndFlush(any())).thenAnswer(call -> {
            MealPlan plan = call.getArgument(0);
            if (plan.getId() == null) {
                plan.setId(42L);
                plan.setVersion(0L);
                long id = 1;
                for (var item : plan.getItems()) item.setId(id++);
            } else plan.setVersion(plan.getVersion() + 1);
            return plan;
        });
        when(plans.saveAllAndFlush(anyList())).thenAnswer(call -> call.getArgument(0));
    }

    @AfterEach void close() { executor.shutdown(); }

    private void rejected() {
        var error = assertThrows(OptimizerBusinessException.class, () -> optimizer.generateOptimalDailyMealPlan(7L, day));
        assertEquals(422, error.getStatus().value());
    }

    @Test void exactDailyBoundsAndMissingEvidence() {
        var snack = dishes.get(1);
        snack.setSodiumX100(239999L);
        snack.setCholesterolX100(29999L);
        snack.setEnergyX100(0L);
        rejected();
        snack.setEnergyX100(32000L);
        var result = optimizer.generateOptimalDailyMealPlan(7L, day);
        assertEquals(1760, result.getActualCaloriesKcal().intValueExact());
        assertEquals(80, result.getActualTotalGl().intValueExact());
        assertEquals(new BigDecimal("299.99"), result.getActualCholesterolMg());
        assertEquals(new BigDecimal("2399.99"), result.getActualSodiumMg());
        snack.setEnergyX100(32001L);
        rejected();
        snack.setEnergyX100(16000L);
        snack.setSodiumX100(240000L);
        rejected();
        snack.setSodiumX100(0L);
        snack.setCholesterolX100(30000L);
        rejected();
        snack.setCholesterolX100(0L);
        snack.setReferenceGlX100(801L);
        rejected();
        snack.setReferenceGlX100(null);
        rejected();
        snack.setReferenceGlX100(0L);
        snack.setReferenceGi(new BigDecimal("50.01"));
        rejected();
        snack.setReferenceGi(null);
        rejected();
        snack.setReferenceGi(BigDecimal.ZERO);
        snack.setFiberX10(null);
        rejected();
        snack.setFiberX10(0L);
        dishes.getFirst().setEnergyX100(8500L);
        snack.setEnergyX100(15000L);
        assertEquals(1440, optimizer.generateOptimalDailyMealPlan(7L, day).getActualCaloriesKcal().intValueExact());
        snack.setEnergyX100(14999L);
        rejected();
    }

    @Test void roundingHalfServingsCannotPersistAnOverLimitTotal() {
        var snack = dishes.get(1);
        snack.setMinServingX2(1);
        snack.setMaxServingX2(1);
        snack.setSodiumX100(479999L);
        rejected();
        snack.setSodiumX100(479998L);
        assertEquals(new BigDecimal("2399.99"), optimizer.generateOptimalDailyMealPlan(7L, day).getActualSodiumMg());
    }

    @Test void nutritionGoalsGuideSelectionButDoNotBlockAFeasibleDay() {
        var snack = dishes.get(1);
        snack.setFiberX10(0L);
        var fruit = dish(22, SNACK);
        fruit.setFruitGramsX100(15000);
        dishes.add(fruit);
        var input = day.toBuilder().includeDishId(null).build();
        var preferred = optimizer.generateOptimalDailyMealPlan(7L, input);
        assertEquals(22L, preferred.getMealsBySlot().get(MealSlot.SNACK).getFirst().getDishId());
        dishes.remove(fruit);
        dishes.forEach(dish -> {
            dish.setFiberX10(0L);
            dish.setProteinX10(0L);
            dish.setFatX10(0L);
        });
        var fallback = optimizer.generateOptimalDailyMealPlan(7L, input);
        assertEquals(0, fallback.getActualFiberG().signum());
        assertEquals(4, fallback.getMealsBySlot().size());
    }

    @Test void sevenConsecutiveDaysAreSavedTogether() {
        var week = optimizer.generateWeeklyMealPlans(7L, day);
        assertEquals(7, week.size());
        for (int i = 0; i < 7; i++) {
            assertEquals(day.getPlanDate().plusDays(i), week.get(i).getPlanDate());
            var meals = week.get(i).getMealsBySlot();
            assertEquals(Set.of(BREAKFAST, LUNCH, MealSlot.SNACK, DINNER), meals.keySet());
            assertEquals(1, meals.get(MealSlot.SNACK).size());
            assertEquals(SNACK, meals.get(MealSlot.SNACK).getFirst().getDishRole());
            assertEquals(160, meals.get(MealSlot.SNACK).getFirst().getCaloriesKcal().intValueExact());
            assertEquals(1600, week.get(i).getActualCaloriesKcal().intValueExact());
        }
        verify(plans).saveAllAndFlush(anyList());
        verifyNoMoreInteractions(plans);
    }

    @Test void noPlanWritesIfThirdDayLacksProtein() {
        dishes.removeIf(d -> d.getRole() == PROTEIN_DISH && d.getDishId() > 9);
        var error = assertThrows(OptimizerBusinessException.class, () -> optimizer.generateWeeklyMealPlans(7L, day));
        assertEquals(422, error.getStatus().value());
        assertTrue(error.getMessage().contains("2030-01-03"));
        verifyNoInteractions(plans);
    }

    @Test void cannotFillSnackWithAMainDishEvenIfMislabeled() {
        dishes.get(1).setRole(PROTEIN_DISH);
        rejected();
        verifyNoInteractions(plans);
    }

    @Test void previewAndApplyRecheckEveryPortionAndSignature() {
        checkSwap(PROTEIN_DISH);
    }

    @Test void previewAndApplySingleSnack() {
        checkSwap(SNACK);
    }

    private void checkSwap(DishRole role) {
        optimizer.generateOptimalDailyMealPlan(7L, day);
        var saved = org.mockito.ArgumentCaptor.forClass(MealPlan.class);
        verify(plans).saveAndFlush(saved.capture());
        var plan = saved.getValue();
        when(plans.findById(42L)).thenReturn(Optional.of(plan));
        when(plans.findOwnedForUpdate(42L, 7L)).thenReturn(Optional.of(plan));
        var changes = new CheckedMealChangeService(plans, templates, weights, catalog, engine, executor);
        var original = plan.getItems().stream().filter(i -> i.getDishRole() == role).findFirst().orElseThrow();
        var previousId = original.getDishId();
        var replacement = dish(100, role);
        dishes.add(replacement);
        var input = CheckedMealChangeRequest.builder().expectedVersion(0L).itemId(original.getId())
                .newDishId(100L).newServingScaledX2(2).build();
        var preview = changes.preview(7L, 42L, input);
        assertTrue(preview.isValidationPassed());
        assertEquals(1, preview.getMealsBySlot().get(MealSlot.SNACK).size());
        assertEquals(previousId, original.getDishId());
        input.setPreviewSignature(preview.getChangeSignature());
        replacement.setReferenceGlX100(801L);
        assertEquals(422, assertThrows(OptimizerBusinessException.class, () -> changes.apply(7L, 42L, input)).getStatus().value());
        replacement.setReferenceGlX100(799L);
        assertEquals(409, assertThrows(OptimizerBusinessException.class, () -> changes.apply(7L, 42L, input)).getStatus().value());
        assertEquals(previousId, original.getDishId());
        replacement.setReferenceGlX100(800L);
        var applied = changes.apply(7L, 42L, input);
        assertTrue(applied.isValidationPassed());
        var snacks = applied.getMealsBySlot().get(MealSlot.SNACK);
        assertEquals(1, snacks.size());
        assertEquals(role == SNACK ? 100L : 2L, snacks.getFirst().getDishId());
        assertEquals(100L, original.getDishId());
    }
}
