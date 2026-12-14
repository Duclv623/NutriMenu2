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
                .caloriesX10(1600).energyX100(16000L).netCarbX10(220).sourceCarbsX100(2200L)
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
                .referenceGlX100(2400L).netCarbX10(660).sourceCarbsX100(6600L)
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

    // Opt-in timing run with the actual DTOs exported by CatalogSearchTest, without user data.
    @Test
    @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named = "energy.benchmark", matches = "true")
    void measureWorkbookDaysAndWeeks() {
        var fixture = new java.io.File("../foodcatalogservice/target/energy-candidates.json");
        dishes.clear();
        dishes.addAll(Arrays.asList(new tools.jackson.databind.ObjectMapper().readValue(fixture, DishSolverDto[].class)));
        assertEquals(442, dishes.size());
        Set<Long> disliked = new HashSet<>();
        for (int i = 0; i < dishes.size(); i += 10) {
            var d = dishes.get(i);
            d.setPreference(DishSolverDto.Preference.DISLIKE);
            disliked.add(d.getDishId());
        }
        when(weights.findFirstByIsDefaultTrue()).thenReturn(Optional.of(SolverWeightProfile.builder()
                .weightCarbDeviation(60L).weightGlycemicLoad(35L).weightFiberBonus(18L).build()));
        int attempts = 0, successes = 0;
        for (int target : new int[]{3500, 2306, 1400, 1800, 2000, 2600, 2800}) {
            if (Integer.getInteger("energy.target", target) != target) continue;
            var request = day.toBuilder().includeDishId(null).targetCaloriesKcal(BigDecimal.valueOf(target))
                    .enableRandomPerturbation(Boolean.getBoolean("energy.noise"))
                    .targetNetCarbG(grams(target, .55, 4)).targetProteinG(grams(target, .175, 4))
                    .targetFatG(grams(target, .275, 9)).build();
            for (int days : Boolean.getBoolean("energy.quick") ? new int[]{1} : new int[]{1, 7}) {
                attempts++;
                long start = System.nanoTime();
                try {
                    var results = days == 1 ? List.of(optimizer.generateOptimalDailyMealPlan(7L, request))
                            : optimizer.generateWeeklyMealPlans(7L, request);
                    assertEquals(days, results.size());
                    successes++;
                    for (var result : results) {
                        assertEquals(2, result.getEnergyPolicyVersion());
                        assertTrue(result.getActualCaloriesKcal().compareTo(result.getMinEnergyKcal()) >= 0);
                        assertTrue(result.getActualCaloriesKcal().compareTo(result.getMaxEnergyKcal()) <= 0);
                        assertTrue(result.getActualTotalGl().compareTo(BigDecimal.valueOf(80)) <= 0);
                        assertTrue(result.getActualSodiumMg().compareTo(BigDecimal.valueOf(2400)) < 0);
                        assertTrue(result.getActualCholesterolMg().compareTo(BigDecimal.valueOf(300)) < 0);
                        long count = result.getMealsBySlot().values().stream().flatMap(Collection::stream)
                                .filter(item -> disliked.contains(item.getDishId())).count();
                        System.out.printf(Locale.ROOT, "ENERGY %d %d %s %.2f %+.3f%% %dms disliked=%d%n",
                                target, days, result.getPlanDate(), result.getActualCaloriesKcal(),
                                100 * (result.getActualCaloriesKcal().doubleValue() / target - 1), result.getSolveTimeMs(), count);
                    }
                } catch (OptimizerBusinessException ex) {
                    assertTrue(Set.of(422, 503).contains(ex.getStatus().value()));
                    System.out.printf("ENERGY %d %d FAILED %s %s%n", target, days, ex.getStatus(), ex.getMessage());
                }
                System.out.printf("ELAPSED %d %d %dms%n", target, days, (System.nanoTime() - start) / 1_000_000);
            }
        }
        System.out.printf("RESULT %d/%d requests completed%n", successes, attempts);
        assertTrue(attempts > 0);
        assertEquals(attempts, successes, "Some workbook days or weeks could not be generated");
    }

    private static BigDecimal grams(int target, double share, int kcal) {
        return BigDecimal.valueOf(Math.round(target * share * 10 / kcal), 1);
    }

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
        snack.setEnergyX100(20800L);
        var result = optimizer.generateOptimalDailyMealPlan(7L, day);
        assertEquals(1648, result.getActualCaloriesKcal().intValueExact());
        assertEquals(2, result.getEnergyPolicyVersion());
        assertEquals(3, result.getEnergyTolerancePct());
        assertEquals(80, result.getActualTotalGl().intValueExact());
        assertEquals(new BigDecimal("299.99"), result.getActualCholesterolMg());
        assertEquals(new BigDecimal("2399.99"), result.getActualSodiumMg());
        snack.setEnergyX100(20801L);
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
        snack.setEnergyX100(11200L);
        assertEquals(1552, optimizer.generateOptimalDailyMealPlan(7L, day).getActualCaloriesKcal().intValueExact());
        snack.setEnergyX100(11199L);
        rejected();
    }

    @Test void boundariesFor2306IncludeExactLowerAndRoundedUpper() {
        day.setTargetCaloriesKcal(BigDecimal.valueOf(2306));
        dishes.stream().filter(d -> d.getRole() == COMPOSITE_DISH).forEach(d -> d.setEnergyX100(100000L));
        var snack = dishes.get(1);
        // The other seven dishes supply 1960 kcal. Half a serving rounds up at .005 kcal.
        snack.setMinServingX2(1);
        snack.setMaxServingX2(1);
        for (long energy : new long[] {55362, 55363, 83038}) {
            snack.setEnergyX100(energy);
            rejected();
        }
        for (long energy : new long[] {55364, 83035, 83036}) {
            snack.setEnergyX100(energy);
            var result = optimizer.generateOptimalDailyMealPlan(7L, day);
            assertEquals(energy == 55364 ? "2236.82" : "2375.18", result.getActualCaloriesKcal().toPlainString());
        }
        snack.setEnergyX100(83037L);
        rejected();
    }

    @Test void preferencePenaltyIsAppliedOncePerAppearanceAfterTheFloor() {
        var snack = dishes.get(1);
        snack.setBasePreferenceScore(100);
        assertEquals(100, snack.preferenceScore(0));
        snack.setPreference(DishSolverDto.Preference.FAVORITE);
        assertEquals(250, snack.preferenceScore(0));
        snack.setPreference(DishSolverDto.Preference.DISLIKE);
        assertEquals(-200, snack.preferenceScore(0));
        snack.setBasePreferenceScore(1);
        assertEquals(-290, snack.preferenceScore(-18));
        snack.setBasePreferenceScore(100);
        var neutral = dish(99, SNACK);
        neutral.setBasePreferenceScore(100);
        dishes.add(neutral);
        var auto = day.toBuilder().includeDishId(null).build();
        assertEquals(99L, optimizer.generateOptimalDailyMealPlan(7L, auto).getMealsBySlot().get(MealSlot.SNACK).getFirst().getDishId());
        assertEquals(2L, optimizer.generateOptimalDailyMealPlan(7L, day).getMealsBySlot().get(MealSlot.SNACK).getFirst().getDishId());
        snack.setPreference(DishSolverDto.Preference.FAVORITE);
        assertEquals(2L, optimizer.generateOptimalDailyMealPlan(7L, auto).getMealsBySlot().get(MealSlot.SNACK).getFirst().getDishId());
        dishes.remove(neutral);
        snack.setPreference(DishSolverDto.Preference.DISLIKE);
        assertEquals(2L, optimizer.generateOptimalDailyMealPlan(7L, auto).getMealsBySlot().get(MealSlot.SNACK).getFirst().getDishId());
    }

    @Test void olderPlansKeepTheirOriginalPolicyWhenReplacingADish() {
        optimizer.generateOptimalDailyMealPlan(7L, day);
        var captured = org.mockito.ArgumentCaptor.forClass(MealPlan.class);
        verify(plans).saveAndFlush(captured.capture());
        var plan = captured.getValue();
        when(plans.findById(42L)).thenReturn(Optional.of(plan));
        when(plans.findOwnedForUpdate(42L, 7L)).thenReturn(Optional.of(plan));
        var changes = new CheckedMealChangeService(plans, templates, weights, catalog, engine, executor);
        var old = plan.getItems().stream().filter(i -> i.getDishRole() == SNACK).findFirst().orElseThrow();
        var replacement = dish(100, SNACK);
        replacement.setPreference(DishSolverDto.Preference.DISLIKE);
        dishes.add(replacement);
        var input = CheckedMealChangeRequest.builder().expectedVersion(0L).itemId(old.getId())
                .newDishId(100L).newServingScaledX2(2).build();
        var signed = changes.preview(7L, 42L, input);
        assertEquals(2, signed.getEnergyPolicyVersion());
        input.setPreviewSignature(signed.getChangeSignature());
        plan.setEnergyPolicyVersion(null);
        assertEquals(409, assertThrows(OptimizerBusinessException.class, () -> changes.apply(7L, 42L, input)).getStatus().value());
        plan.setTargetCaloriesKcal(BigDecimal.valueOf(2306));
        replacement.setEnergyX100(66000L);
        var byId = new HashMap<Long, DishSolverDto>();
        dishes.forEach(d -> byId.put(d.getDishId(), d));
        assertTrue(ReplacementService.dayAllows(plan, old, replacement, 2, byId));
        var preview = changes.preview(7L, 42L, input);
        assertEquals(10, preview.getEnergyTolerancePct());
        assertEquals(2100, preview.getActualCaloriesKcal().intValueExact());
        plan.setEnergyPolicyVersion(2);
        assertFalse(ReplacementService.dayAllows(plan, old, replacement, 2, byId));
        assertThrows(OptimizerBusinessException.class, () -> changes.preview(7L, 42L, input));
        plan.setEnergyPolicyVersion(null);
        input.setPreviewSignature(preview.getChangeSignature());
        assertEquals(1, changes.apply(7L, 42L, input).getEnergyPolicyVersion());
    }

    @Test void roundingHalfServingsCannotPersistAnOverLimitTotal() {
        var snack = dishes.get(1);
        snack.setEnergyX100(32000L);
        snack.setCaloriesX10(3200L);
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
        day.setIncludeDishId(6L);
        day.setExcludedDishIds(Set.of(15L));
        var week = optimizer.generateWeeklyMealPlans(7L, day);
        assertEquals(7, week.size());
        var previous = new ArrayDeque<Set<Long>>();
        for (int i = 0; i < 7; i++) {
            assertEquals(day.getPlanDate().plusDays(i), week.get(i).getPlanDate());
            var meals = week.get(i).getMealsBySlot();
            var ids = new HashSet<Long>();
            meals.values().stream().flatMap(Collection::stream)
                    .filter(item -> Set.of(PROTEIN_DISH, COMPOSITE_DISH, SOUP).contains(item.getDishRole()))
                    .forEach(item -> ids.add(item.getDishId()));
            if (i == 0) assertTrue(ids.contains(6L));
            assertFalse(ids.contains(15L));
            for (var past : previous) assertTrue(Collections.disjoint(past, ids));
            previous.addLast(ids);
            if (previous.size() > 2) previous.removeFirst();
            assertEquals(Set.of(BREAKFAST, LUNCH, MealSlot.SNACK, DINNER), meals.keySet());
            assertEquals(1, meals.get(MealSlot.SNACK).size());
            assertEquals(SNACK, meals.get(MealSlot.SNACK).getFirst().getDishRole());
            assertEquals(160, meals.get(MealSlot.SNACK).getFirst().getCaloriesKcal().intValueExact());
            assertEquals(1600, week.get(i).getActualCaloriesKcal().intValueExact());
        }
        verify(plans).saveAllAndFlush(anyList());
        verify(catalog, times(1)).combinedType2Candidates(eq(7L), any(), anySet(), eq(Set.of(15L)), anySet(), eq(false));
        verifyNoMoreInteractions(plans);
    }

    @Test void noPlanWritesIfThirdDayLacksProtein() {
        dishes.removeIf(d -> d.getRole() == PROTEIN_DISH && d.getDishId() > 9);
        var error = assertThrows(OptimizerBusinessException.class, () -> optimizer.generateWeeklyMealPlans(7L, day));
        assertEquals(422, error.getStatus().value());
        assertTrue(error.getMessage().contains("2030-01-03"));
        assertTrue(error.getMessage().contains("món đạm"));
        verifyNoInteractions(plans);
    }

    @Test void timeoutOnTheLastDayDoesNotSaveTheFirstSix() {
        var solver = spy(engine);
        var service = new MealOptimizerService(weights, templates, plans,
                mock(SolverAuditLogRepository.class), catalog, solver, executor);
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        doAnswer(call -> {
            CpSatMealOptimizationEngine.SolverInputContext input = call.getArgument(0);
            assertTrue(input.isWeeklyDay());
            if (calls.incrementAndGet() == 7) throw new java.util.concurrent.CancellationException();
            return call.callRealMethod();
        }).when(solver).solveOptimalMealPlan(any(), anyLong());
        var error = assertThrows(OptimizerBusinessException.class, () -> service.generateWeeklyMealPlans(7L, day));
        assertEquals(503, error.getStatus().value());
        assertTrue(error.getMessage().contains("2030-01-07 (ngày 7/7)"));
        assertTrue(error.getMessage().contains("hết thời gian"));
        verifyNoInteractions(plans);
    }

    @Test void invalidModelAndTimeoutHaveDifferentMessagesAndNeverSaveAWeek() {
        var solver = mock(CpSatMealOptimizationEngine.class);
        var service = new MealOptimizerService(weights, templates, plans,
                mock(SolverAuditLogRepository.class), catalog, solver, executor);
        when(solver.solveOptimalMealPlan(any(), anyLong()))
                .thenReturn(CpSatMealOptimizationEngine.SolverExecutionResult.builder()
                        .status(SolverRunStatus.MODEL_INVALID)
                        .breakdown(com.example.mealoptimizerservice.dto.MathematicalBreakdownDto.builder().build())
                        .build())
                .thenThrow(new java.util.concurrent.CancellationException());
        var invalid = assertThrows(OptimizerBusinessException.class, () -> service.generateWeeklyMealPlans(7L, day));
        assertEquals(500, invalid.getStatus().value());
        assertTrue(invalid.getMessage().contains("Mô hình"));
        var timeout = assertThrows(OptimizerBusinessException.class, () -> service.generateWeeklyMealPlans(7L, day));
        assertEquals(503, timeout.getStatus().value());
        assertTrue(timeout.getMessage().contains("hết thời gian"));
        assertTrue(timeout.getMessage().contains("2030-01-01"));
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
