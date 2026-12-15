package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.client.FoodCatalogIntegrationClient;
import com.example.mealoptimizerservice.client.MealAccountClient;
import com.example.mealoptimizerservice.config.WeeklySettings;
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
    private static WeeklySettings settings(String strategy) {
        return new WeeklySettings(WeeklySettings.Strategy.valueOf(strategy), 3, 700, 3000, 8000, 10000, 15000);
    }
    private final MealOptimizerService optimizer = new MealOptimizerService(weights, templates, plans,
            mock(SolverAuditLogRepository.class), catalog, engine, executor,
            settings(System.getProperty("weekly.testStrategy", "PARALLEL_EARLY_STOP")));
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
        executor.setCorePoolSize(4);
        executor.setMaxPoolSize(8);
        executor.setQueueCapacity(30);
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

    private Set<Long> loadWorkbook() {
        var fixture = new java.io.File("../foodcatalogservice/target/energy-candidates.json");
        dishes.clear();
        dishes.addAll(Arrays.asList(new tools.jackson.databind.ObjectMapper().readValue(fixture, DishSolverDto[].class)));
        assertEquals(505, dishes.size());
        Set<Long> disliked = new HashSet<>();
        for (int i = 0; i < dishes.size(); i += 10) {
            var d = dishes.get(i);
            d.setPreference(DishSolverDto.Preference.DISLIKE);
            disliked.add(d.getDishId());
        }
        when(weights.findFirstByIsDefaultTrue()).thenReturn(Optional.of(SolverWeightProfile.builder()
                .weightCarbDeviation(60L).weightGlycemicLoad(35L).weightFiberBonus(18L).build()));
        return disliked;
    }

    @Test
    @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named = "weekly.benchmark", matches = "true")
    void measureWeeklyStrategies() {
        var disliked = loadWorkbook();
        var os = (com.sun.management.OperatingSystemMXBean) java.lang.management.ManagementFactory.getOperatingSystemMXBean();
        int failures = 0;
        for (int run = 0; run <= Integer.getInteger("weekly.runs", 5); run++) {
            for (int target : run == 0 ? new int[]{2306} : new int[]{1400,1800,2000,2306,2600,2800,3500}) {
                var request = day.toBuilder().includeDishId(null).targetCaloriesKcal(BigDecimal.valueOf(target))
                        .enableRandomPerturbation(true).targetNetCarbG(grams(target, .55, 4))
                        .targetProteinG(grams(target, .175, 4)).targetFatG(grams(target, .275, 9)).build();
                System.out.printf("BEGIN_WEEK %d %d%n", run, target);
                long start = System.nanoTime(), cpu = os.getProcessCpuTime();
                try {
                    var results = optimizer.generateWeeklyMealPlans(7L, request);
                    var elapsed = (System.nanoTime() - start) / 1_000_000;
                    assertEquals(7, results.size());
                    var last = new ArrayDeque<Set<Long>>();
                    for (var result : results) {
                        var energy = result.getActualCaloriesKcal();
                        assertTrue(energy.compareTo(result.getMinEnergyKcal()) >= 0 && energy.compareTo(result.getMaxEnergyKcal()) <= 0);
                        assertTrue(result.getActualTotalGl().compareTo(BigDecimal.valueOf(80)) <= 0);
                        assertTrue(result.getActualSodiumMg().compareTo(BigDecimal.valueOf(2000)) < 0);
                        assertTrue(result.getActualCholesterolMg().compareTo(BigDecimal.valueOf(300)) < 0);
                        assertEquals(4, result.getMealsBySlot().size());
                        double outside = 0;
                        int count = 0;
                        var avoid = new HashSet<Long>();
                        for (var slot : result.getMealsBySlot().entrySet()) {
                            var range = EnergyPolicy.preferredShare(slot.getKey());
                            double kcal = 0;
                            for (var item : slot.getValue()) {
                                kcal += item.getCaloriesKcal().doubleValue();
                                if (disliked.contains(item.getDishId())) count++;
                                if (Set.of(PROTEIN_DISH, COMPOSITE_DISH, SOUP).contains(item.getDishRole())) avoid.add(item.getDishId());
                            }
                            outside += Math.max(0, Math.max(energy.doubleValue()*range.minPct()/100-kcal, kcal-energy.doubleValue()*range.maxPct()/100));
                        }
                        for (var past : last) assertTrue(Collections.disjoint(avoid, past));
                        last.add(avoid);
                        if (last.size() > 2) last.removeFirst();
                        System.out.printf(Locale.ROOT, "BENCH_DAY %d %d %s %.2f %d %.2f %.2f %.2f %.2f %d%n",
                                run, target, result.getPlanDate(), energy, count, outside,
                                result.getActualNetCarbG().subtract(request.getTargetNetCarbG()).abs(),
                                result.getActualProteinG().subtract(request.getTargetProteinG()).abs(),
                                result.getActualFatG().subtract(request.getTargetFatG()).abs(), result.getSolveTimeMs());
                    }
                    System.out.printf("BENCH_WEEK %d %d %d %d %d%n", run, target, elapsed,
                            (os.getProcessCpuTime()-cpu)/1_000_000, java.lang.management.ManagementFactory.getMemoryMXBean().getHeapMemoryUsage().getUsed()/1048576);
                } catch (OptimizerBusinessException e) {
                    failures++;
                    System.out.printf("BENCH_FAILED %d %d %s %s%n", run, target, e.getStatus(), e.getMessage());
                }
            }
        }
        assertEquals(0, failures);
    }

    // Opt-in timing run with the actual DTOs exported by CatalogSearchTest, without user data.
    @Test
    @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named = "energy.benchmark", matches = "true")
    void measureWorkbookDaysAndWeeks() {
        var disliked = loadWorkbook();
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
                        assertTrue(result.getActualSodiumMg().compareTo(BigDecimal.valueOf(2000)) < 0);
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

    @Test void giLimitAllowsStricterRequestsButNeverExceeds55() {
        var snack = dishes.get(1);
        snack.setReferenceGi(BigDecimal.valueOf(55));
        assertTrue(snack.supportsType2(day.getMaxGiAllowed()));
        assertFalse(snack.supportsType2(new BigDecimal("54.99")));
        snack.setReferenceGi(new BigDecimal("55.01"));
        assertFalse(snack.supportsType2(BigDecimal.valueOf(100)));
    }

    @Test void exactDailyBoundsAndMissingEvidence() {
        var snack = dishes.get(1);
        snack.setReferenceGi(BigDecimal.valueOf(55));
        snack.setSodiumX100(199999L);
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
        assertEquals(new BigDecimal("1999.99"), result.getActualSodiumMg());
        var saved = org.mockito.ArgumentCaptor.forClass(MealPlan.class);
        verify(plans).saveAndFlush(saved.capture());
        assertEquals(0, BigDecimal.valueOf(55).compareTo(saved.getValue().getMaxGiAllowed()));
        assertEquals(BigDecimal.valueOf(2000), saved.getValue().getMaxDailySodiumMg());
        snack.setEnergyX100(20801L);
        rejected();
        snack.setEnergyX100(16000L);
        snack.setSodiumX100(200000L);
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
        snack.setReferenceGi(new BigDecimal("55.01"));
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
        snack.setSodiumX100(399999L);
        rejected();
        snack.setSodiumX100(399998L);
        assertEquals(new BigDecimal("1999.99"), optimizer.generateOptimalDailyMealPlan(7L, day).getActualSodiumMg());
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
        verify(plans).findScheduleWithItems(7L, day.getPlanDate().minusDays(2), day.getPlanDate().plusDays(8));
        verifyNoMoreInteractions(plans);
    }

    @Test void noPlanWritesIfThirdDayLacksProtein() {
        dishes.removeIf(d -> d.getRole() == PROTEIN_DISH && d.getDishId() > 9);
        var error = assertThrows(OptimizerBusinessException.class, () -> optimizer.generateWeeklyMealPlans(7L, day));
        assertEquals(422, error.getStatus().value());
        assertTrue(error.getMessage().contains("2030-01-03"));
        assertTrue(error.getMessage().contains("món đạm"));
        verify(plans, never()).saveAndFlush(any());
        verify(plans, never()).saveAllAndFlush(anyList());
    }

    @Test void timeoutOnTheLastDayDoesNotSaveTheFirstSix() {
        var solver = spy(engine);
        var service = new MealOptimizerService(weights, templates, plans,
                mock(SolverAuditLogRepository.class), catalog, solver, executor, settings("SEQUENTIAL"));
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
        verify(plans, never()).saveAndFlush(any());
        verify(plans, never()).saveAllAndFlush(anyList());
    }

    @Test void invalidModelAndTimeoutHaveDifferentMessagesAndNeverSaveAWeek() {
        var solver = mock(CpSatMealOptimizationEngine.class);
        var service = new MealOptimizerService(weights, templates, plans,
                mock(SolverAuditLogRepository.class), catalog, solver, executor, settings("SEQUENTIAL"));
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
        verify(plans, never()).saveAndFlush(any());
        verify(plans, never()).saveAllAndFlush(anyList());
    }

    @Test void cannotFillSnackWithAMainDishEvenIfMislabeled() {
        dishes.get(1).setRole(PROTEIN_DISH);
        rejected();
        verify(plans, never()).saveAndFlush(any());
        verify(plans, never()).saveAllAndFlush(anyList());
    }

    private MealPlan neighbor(int offset, long... ids) {
        return MealPlan.builder().planDate(day.getPlanDate().plusDays(offset))
                .items(Arrays.stream(ids).mapToObj(id -> MealPlanItem.builder().dishId(id)
                        .dishRole(PROTEIN_DISH).catalogDish(true).build()).toList()).build();
    }

    @Test void existingPlanInTheMiddleRejectsTheWholeWeekBeforeFetchingFood() {
        when(plans.findScheduleWithItems(eq(7L), any(), any())).thenReturn(List.of(neighbor(3)));
        var conflict = assertThrows(OptimizerBusinessException.class, () -> optimizer.generateWeeklyMealPlans(7L, day));
        assertEquals(409, conflict.getStatus().value());
        assertTrue(conflict.getMessage().contains("2030-01-04"));
        verifyNoInteractions(catalog, weights, templates);
        verify(plans, never()).saveAllAndFlush(anyList());
    }

    @Test void aPinnedDishCannotBypassEitherSideOfTheCalendar() {
        for (int offset : List.of(-2, -1, 1, 2)) {
            when(plans.findScheduleWithItems(eq(7L), any(), any())).thenReturn(List.of(neighbor(offset, 6L)));
            var request = day.toBuilder().includeDishId(6L).build();
            var error = assertThrows(OptimizerBusinessException.class, () -> optimizer.generateOptimalDailyMealPlan(7L, request));
            assertEquals(422, error.getStatus().value());
            assertTrue(error.getMessage().contains(day.getPlanDate().plusDays(offset)
                    .format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy"))));
        }
        verify(plans, never()).saveAndFlush(any());
    }

    @Test void allStrategiesFilterBothWeekBoundariesWithoutSavingTemporaryExclusions() {
        when(plans.findScheduleWithItems(eq(7L), any(), any())).thenReturn(List.of(neighbor(-2, 6L),
                neighbor(-1, 7L), neighbor(7, 8L), neighbor(8, 9L)));
        day.setExcludedDishIds(Set.of(15L));
        for (var strategy : WeeklySettings.Strategy.values()) {
            var service = new MealOptimizerService(weights, templates, plans,
                    mock(SolverAuditLogRepository.class), catalog, engine, executor, settings(strategy.name()));
            var result = service.generateWeeklyMealPlans(7L, day);
            for (int i = 0; i < 7; i++) {
                var ids = result.get(i).getMealsBySlot().values().stream().flatMap(Collection::stream)
                        .map(item -> item.getDishId()).toList();
                if (i == 0) assertFalse(ids.contains(6L));
                if (i <= 1) assertFalse(ids.contains(7L));
                if (i >= 5) assertFalse(ids.contains(8L));
                if (i == 6) assertFalse(ids.contains(9L));
            }
        }
        verify(plans, times(3)).saveAllAndFlush(argThat((List<MealPlan> week) ->
                week.size() == 7 && week.stream().allMatch(p -> p.getExcludedDishIds().equals(Set.of(15L)))));
    }

    @Test void failedLaterWaveRetriesFromDayOneWithTheOriginalCalendar() {
        var solver = spy(engine);
        var service = new MealOptimizerService(weights, templates, plans,
                mock(SolverAuditLogRepository.class), catalog, solver, executor, settings("PARALLEL"));
        var firstAttempt = new java.util.concurrent.atomic.AtomicBoolean(true);
        var dayOneCount = new java.util.concurrent.atomic.AtomicInteger();
        doAnswer(call -> {
            CpSatMealOptimizationEngine.SolverInputContext input = call.getArgument(0);
            if (input.getWeeklyDate().equals(day.getPlanDate())) dayOneCount.incrementAndGet();
            if (input.getWeeklyDate().equals(day.getPlanDate().plusDays(1)) && firstAttempt.getAndSet(false))
                return CpSatMealOptimizationEngine.SolverExecutionResult.builder().status(SolverRunStatus.INFEASIBLE)
                        .breakdown(com.example.mealoptimizerservice.dto.MathematicalBreakdownDto.builder().build()).build();
            return call.callRealMethod();
        }).when(solver).solveOptimalMealPlan(any(), anyLong());
        when(plans.findScheduleWithItems(eq(7L), any(), any())).thenReturn(List.of(neighbor(-1, 6L)));
        var week = service.generateWeeklyMealPlans(7L, day);
        assertEquals(7, week.size());
        assertEquals(2, dayOneCount.get());
        assertTrue(week.getFirst().getMealsBySlot().values().stream().flatMap(Collection::stream)
                .noneMatch(i -> i.getDishId().equals(6L)));
        verify(plans).saveAllAndFlush(anyList());
        verify(catalog).combinedType2Candidates(anyLong(), any(), anySet(), anySet(), anySet(), anyBoolean());
    }

    @Test void changedNeighborsInvalidatePreviewEvenWhenAnotherDishWasEdited() {
        optimizer.generateOptimalDailyMealPlan(7L, day);
        var saved = org.mockito.ArgumentCaptor.forClass(MealPlan.class);
        verify(plans).saveAndFlush(saved.capture());
        var plan = saved.getValue();
        when(plans.findById(42L)).thenReturn(Optional.of(plan));
        when(plans.findOwnedForUpdate(42L, 7L)).thenReturn(Optional.of(plan));
        var changes = new CheckedMealChangeService(plans, templates, weights, catalog, engine, executor);
        var original = plan.getItems().stream().filter(i -> i.getDishRole() == PROTEIN_DISH).findFirst().orElseThrow();
        dishes.add(dish(100, PROTEIN_DISH));
        var input = CheckedMealChangeRequest.builder().expectedVersion(0L).itemId(original.getId())
                .newDishId(100L).newServingScaledX2(2).build();
        var oldRepeat = neighbor(-1, original.getDishId());
        when(plans.findScheduleWithItems(eq(7L), any(), any())).thenReturn(List.of(oldRepeat));
        var preview = changes.preview(7L, 42L, input);
        input.setPreviewSignature(preview.getChangeSignature());
        when(plans.findScheduleWithItems(eq(7L), any(), any())).thenReturn(List.of(oldRepeat, neighbor(2, 900L)));
        assertEquals(409, assertThrows(OptimizerBusinessException.class, () -> changes.apply(7L, 42L, input)).getStatus().value());
        when(plans.findScheduleWithItems(eq(7L), any(), any())).thenReturn(List.of(oldRepeat, neighbor(2, 100L)));
        assertEquals(409, assertThrows(OptimizerBusinessException.class, () -> changes.apply(7L, 42L, input)).getStatus().value());
        assertEquals(422, assertThrows(OptimizerBusinessException.class, () -> changes.preview(7L, 42L, input)).getStatus().value());
        assertEquals(0L, plan.getVersion());
    }

    @Test void repeatedDishCanKeepItsIdButReplacementsCannotCreateNewRepeats() {
        optimizer.generateOptimalDailyMealPlan(7L, day);
        var saved = org.mockito.ArgumentCaptor.forClass(MealPlan.class);
        verify(plans).saveAndFlush(saved.capture());
        var plan = saved.getValue();
        plan.setEnergyPolicyVersion(null);
        when(plans.findById(42L)).thenReturn(Optional.of(plan));
        when(plans.findOwnedForUpdate(42L, 7L)).thenReturn(Optional.of(plan));
        var target = plan.getItems().stream().filter(i -> i.getDishRole() == PROTEIN_DISH).findFirst().orElseThrow();
        var original = dishes.stream().filter(d -> d.getDishId().equals(target.getDishId())).findFirst().orElseThrow();
        original.setMinServingX2(1);
        dishes.add(dish(100, PROTEIN_DISH));
        dishes.add(dish(101, PROTEIN_DISH));
        when(plans.findScheduleWithItems(eq(7L), any(), any())).thenReturn(
                List.of(neighbor(-2, target.getDishId(), 100L)));
        var accounts = mock(MealAccountClient.class);
        var profile = new MealAccountClient.Profile(40, "male", null, null, "light", "maintain",
                Set.of(), Set.of(), true, false, false, true, 1L, new MealAccountClient.WeightEnergy(1600));
        when(accounts.account("token")).thenReturn(new MealAccountClient.MealAccount(7L, profile, Map.of()));
        var personal = new PersonalMealPlanService(accounts, catalog, optimizer, null, plans, null, null, null);
        var replacements = new ReplacementService(accounts, personal, plans, catalog);
        var intent = new ReplacementService.Intent(false, false, false, null, null, null, null, null, null);
        var options = replacements.options("token", 42L, new ReplacementService.Request(1, 1, target.getId(), intent));
        var ids = options.stream().map(ReplacementService.Option::dishId).toList();
        assertFalse(ids.contains("100"));
        assertTrue(ids.contains("101"));
        assertTrue(ids.contains(target.getDishId().toString()));
        var changes = new CheckedMealChangeService(plans, templates, weights, catalog, engine, executor);
        var input = CheckedMealChangeRequest.builder().expectedVersion(0L).itemId(target.getId())
                .newDishId(target.getDishId()).newServingScaledX2(1).build();
        var preview = changes.preview(7L, 42L, input);
        input.setPreviewSignature(preview.getChangeSignature());
        assertTrue(changes.apply(7L, 42L, input).isValidationPassed());
        assertEquals(1, target.getServingScaledX2());
    }

    @Test void globalTimeoutCancelsTheBatchAndDoesNotRetryOrPersist() throws Exception {
        var solver = mock(CpSatMealOptimizationEngine.class);
        var settings = new WeeklySettings(WeeklySettings.Strategy.PARALLEL_EARLY_STOP, 3, 700, 3000, 8000, 10000, 300);
        var service = new MealOptimizerService(weights, templates, plans,
                mock(SolverAuditLogRepository.class), catalog, solver, executor, settings);
        var cancelled = new java.util.concurrent.CountDownLatch(3);
        when(solver.solveOptimalMealPlan(any(), anyLong())).thenAnswer(call -> {
            try {
                Thread.sleep(10000);
                throw new AssertionError("A cancelled worker was left running");
            } finally {
                cancelled.countDown();
            }
        });
        var error = assertThrows(OptimizerBusinessException.class, () -> service.generateWeeklyMealPlans(7L, day));
        assertEquals(503, error.getStatus().value());
        assertTrue(cancelled.await(2, java.util.concurrent.TimeUnit.SECONDS));
        verify(solver, times(3)).solveOptimalMealPlan(any(), anyLong());
        verify(plans, never()).saveAllAndFlush(anyList());
    }

    @Test void previewAndApplyRecheckEveryPortionAndSignature() {
        checkSwap(PROTEIN_DISH);
    }

    @Test void previewAndApplySingleSnack() {
        checkSwap(SNACK);
    }

    @Test void replacementUsesCurrentSodiumLimitForOlderPlans() {
        optimizer.generateOptimalDailyMealPlan(7L, day);
        var saved = org.mockito.ArgumentCaptor.forClass(MealPlan.class);
        verify(plans).saveAndFlush(saved.capture());
        var plan = saved.getValue();
        plan.setMaxDailySodiumMg(BigDecimal.valueOf(2200));
        when(plans.findById(42L)).thenReturn(Optional.of(plan));
        when(plans.findOwnedForUpdate(42L, 7L)).thenReturn(Optional.of(plan));
        var changes = new CheckedMealChangeService(plans, templates, weights, catalog, engine, executor);
        var original = plan.getItems().stream().filter(i -> i.getDishRole() == SNACK).findFirst().orElseThrow();
        var replacement = dish(100, SNACK);
        dishes.add(replacement);
        var byId = new HashMap<Long, DishSolverDto>();
        dishes.forEach(dish -> byId.put(dish.getDishId(), dish));
        var input = CheckedMealChangeRequest.builder().expectedVersion(0L).itemId(original.getId())
                .newDishId(100L).newServingScaledX2(2).build();

        replacement.setSodiumX100(199999L);
        assertTrue(ReplacementService.dayAllows(plan, original, replacement, 2, byId));
        var preview = changes.preview(7L, 42L, input);
        assertEquals(new BigDecimal("1999.99"), preview.getActualSodiumMg());
        input.setPreviewSignature(preview.getChangeSignature());

        replacement.setSodiumX100(200000L);
        assertFalse(ReplacementService.dayAllows(plan, original, replacement, 2, byId));
        assertEquals(422, assertThrows(OptimizerBusinessException.class,
                () -> changes.preview(7L, 42L, input)).getStatus().value());
        assertEquals(422, assertThrows(OptimizerBusinessException.class,
                () -> changes.apply(7L, 42L, input)).getStatus().value());
        assertEquals(2L, original.getDishId());
        assertEquals(BigDecimal.valueOf(2200), plan.getMaxDailySodiumMg());

        replacement.setSodiumX100(199999L);
        var applied = changes.apply(7L, 42L, input);
        assertEquals(new BigDecimal("1999.99"), applied.getActualSodiumMg());
        assertEquals(BigDecimal.valueOf(2000), plan.getMaxDailySodiumMg());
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
