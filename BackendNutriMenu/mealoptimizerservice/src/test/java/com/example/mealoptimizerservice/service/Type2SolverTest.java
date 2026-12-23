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
        // Only the opt-in comparison uses the historical sequential time budget.
        int budget = Boolean.getBoolean("weekly.benchmark") && "SEQUENTIAL".equals(strategy)
                ? Integer.getInteger("weekly.sequentialBudgetMs", 15000) : 15000;
        return new WeeklySettings(WeeklySettings.Strategy.valueOf(strategy), 3, 700, 3000, 8000, 10000, budget);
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
                .validMealSlots(role == SNACK ? EnumSet.of(MealSlot.CatalogSlot.SNACK)
                        : EnumSet.of(MealSlot.CatalogSlot.LUNCH, MealSlot.CatalogSlot.DINNER))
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
                .validMealSlots(EnumSet.of(MealSlot.CatalogSlot.BREAKFAST)).caloriesX10(4800).energyX100(48000L)
                .referenceGlX100(2400L).netCarbX10(660).sourceCarbsX100(6600L)
                .fiberX10(66L).proteinX10(210L).fatX10(147L).build());
        var slots = List.of(BREAKFAST, LUNCH, MealSlot.AFTERNOON_SNACK, DINNER).stream()
                .map(slot -> MealSlotTemplate.builder().mealSlot(slot)
                        .calorieRatioPct(BigDecimal.valueOf(slot == MealSlot.AFTERNOON_SNACK ? 10 : 30)).build()).toList();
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
        var fixture = new java.io.File(System.getProperty("energy.fixture", "../foodcatalogservice/target/energy-candidates.json"));
        dishes.clear();
        dishes.addAll(Arrays.asList(new tools.jackson.databind.ObjectMapper().readValue(fixture, DishSolverDto[].class)));
        assertEquals(508, dishes.size());
        assertEquals(3, dishes.stream().filter(d -> d.getReferenceGi().signum() == 0).count());
        Set<Long> disliked = new HashSet<>();
        for (int i = 0; i < dishes.size(); i += 10) {
            var d = dishes.get(i);
            d.setPreference(DishSolverDto.Preference.DISLIKE);
            disliked.add(d.getDishId());
        }
        for (var band : EnergyBand.values()) {
            var rows = band.slots().stream().map(slot -> MealSlotTemplate.builder().mealSlot(slot)
                    .templateCode(band.templateCode()).calorieRatioPct(BigDecimal.valueOf(band.nominalShare(slot))).build()).toList();
            when(templates.findByTemplateCodeOrderByIdAsc(band.templateCode())).thenReturn(rows);
        }
        return disliked;
    }

    private GenerateDailyMealRequest workbookDay(int target, boolean noise) {
        var band = EnergyBand.forKcal(target);
        return day.toBuilder().includeDishId(null).targetCaloriesKcal(BigDecimal.valueOf(target))
                .enableRandomPerturbation(noise).templateCode(band.templateCode())
                .targetNetCarbG(band.carbG(target)).targetProteinG(band.proteinG(target))
                .targetFatG(band.fatG(target)).build();
    }

    @Test
    @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named = "weekly.benchmark", matches = "true")
    void measureWeeklyStrategies() {
        var disliked = loadWorkbook();
        // The chapter runner retains the denominator even when a request fails.
        // Normal JUnit runs keep the strict assertions below.
        boolean observe = Boolean.getBoolean("weekly.observe");
        System.out.printf("REPORT_CONFIG %s %d %d %d%n", System.getProperty("weekly.testStrategy", "PARALLEL_EARLY_STOP"),
                settings(System.getProperty("weekly.testStrategy", "PARALLEL_EARLY_STOP")).budgetMs(), dishes.size(), disliked.size());
        var os = (com.sun.management.OperatingSystemMXBean) java.lang.management.ManagementFactory.getOperatingSystemMXBean();
        int failures = 0;
        for (int run = 0; run <= Integer.getInteger("weekly.runs", 5); run++) {
            for (int target : run == 0 ? new int[]{2306} : new int[]{1400,1800,2000,2306,2600,2800,3500}) {
                var request = workbookDay(target, true);
                System.out.printf("BEGIN_WEEK %d %d%n", run, target);
                long start = System.nanoTime(), cpu = os.getProcessCpuTime();
                try {
                    var results = optimizer.generateWeeklyMealPlans(7L, request);
                    var elapsed = (System.nanoTime() - start) / 1_000_000;
                    if (observe && (results.size() != 7 || results.stream()
                            .map(r -> r.getPlanDate()).distinct().count() != 7)) {
                        System.out.printf("BENCH_FAILED %d %d INCOMPLETE days=%d%n", run, target, results.size());
                        continue;
                    }
                    assertEquals(7, results.size());
                    var last = new ArrayDeque<Set<Long>>();
                    for (var result : results) {
                        var energy = result.getActualCaloriesKcal();
                        if (!observe) {
                            assertTrue(energy.compareTo(result.getMinEnergyKcal()) >= 0 && energy.compareTo(result.getMaxEnergyKcal()) <= 0);
                            assertTrue(result.getActualTotalGl().compareTo(BigDecimal.valueOf(80)) <= 0);
                            assertTrue(result.getActualSodiumMg().compareTo(BigDecimal.valueOf(2000)) < 0);
                            assertTrue(result.getActualCholesterolMg().compareTo(BigDecimal.valueOf(300)) < 0);
                            assertEquals(EnergyBand.forKcal(target).slots(), result.getMealsBySlot().keySet());
                        }
                        double outside = 0;
                        int count = 0;
                        var avoid = new HashSet<Long>();
                        for (var slot : result.getMealsBySlot().entrySet()) {
                            var range = EnergyBand.forKcal(target).preferredShare(slot.getKey());
                            double kcal = 0;
                            for (var item : slot.getValue()) {
                                kcal += item.getCaloriesKcal().doubleValue();
                                if (disliked.contains(item.getDishId())) count++;
                                if (Set.of(PROTEIN_DISH, COMPOSITE_DISH, SOUP).contains(item.getDishRole())) avoid.add(item.getDishId());
                            }
                            outside += Math.max(0, Math.max(energy.doubleValue()*range.minPct()/100-kcal, kcal-energy.doubleValue()*range.maxPct()/100));
                        }
                        boolean repeated = last.stream().anyMatch(past -> !Collections.disjoint(avoid, past));
                        if (observe) {
                            // Collected after timing. The Python summary recomputes each criterion.
                            long meals = result.getMealsBySlot().values().stream().filter(items -> !items.isEmpty()).count();
                            System.out.printf(Locale.ROOT, "BENCH_CHECK %d %d %s %d %.2f %.2f %.2f %d %.4f%n",
                                    run, target, result.getPlanDate(), meals, result.getActualTotalGl(),
                                    result.getActualSodiumMg(), result.getActualCholesterolMg(), repeated ? 1 : 0, outside);
                        } else {
                            assertFalse(repeated);
                        }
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
        if (!observe) assertEquals(0, failures);
    }

    // Opt-in timing run with the actual DTOs exported by CatalogSearchTest, without user data.
    @Test
    @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named = "energy.benchmark", matches = "true")
    void measureWorkbookDaysAndWeeks() {
        var disliked = loadWorkbook();
        int attempts = 0, successes = 0;
        int[] targets = Boolean.getBoolean("energy.report")
                ? new int[]{1400, 1800, 2000, 2306, 2600, 2800, 3500, 1600}
                : new int[]{3500, 2306, 1400, 1800, 2000, 2600, 2800};
        for (int target : targets) {
            if (Integer.getInteger("energy.target", target) != target) continue;
            var request = workbookDay(target, Boolean.getBoolean("energy.noise"));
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
                        WorkbookMealPlanTest.report(target, days, result.getPlanDate().getDayOfMonth(), 0, result);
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
                        if (Boolean.getBoolean("energy.report")) {
                            assertEquals(EnergyBand.forKcal(target).slots(), result.getMealsBySlot().keySet());
                            System.out.printf(Locale.ROOT, "REPORT_DAY %d %.2f %.2f %.2f %.2f %d %d %s%n",
                                    target, result.getActualCaloriesKcal(), result.getActualTotalGl(),
                                    result.getActualSodiumMg(), result.getActualCholesterolMg(),
                                    result.getSolveTimeMs(), count, result.getSolverStatus());
                            result.getMealsBySlot().forEach((slot, items) -> items.forEach(item ->
                                    System.out.printf(Locale.ROOT, "REPORT_ITEM %d %s %d %.1f %.2f %.2f%n",
                                            target, slot, item.getDishId(), item.getServingMultiplier(),
                                            item.getCaloriesKcal(), item.getGlycemicLoad())));
                        }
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

    @Test
    @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named = "energy.report", matches = "true")
    void verifyReportPortions() {
        loadWorkbook();
        var ids = new HashMap<String, Long>();
        dishes.forEach(d -> ids.put(d.getCode(), d.getDishId()));
        // This experiment changes only the cherries in the separate snack, never the ten-item menu.
        var sides = new HashSet<Long>();
        dishes.stream().filter(d -> d.getRole() == SNACK).forEach(d -> sides.add(d.getDishId()));
        var slots = templates.findByTemplateCodeOrderByIdAsc("STANDARD_4_MEALS");
        for (int half : new int[]{3, 2, 1}) {
            var fixed = Map.of(
                    BREAKFAST, Map.of(ids.get("NM_CO_021"), 2),
                    LUNCH, Map.of(ids.get("NM_ST_022"), 2, ids.get("NM_PR_015"), 1,
                            ids.get("NM_VE_084"), 3, ids.get("NM_SO_014"), 2),
                    MealSlot.AFTERNOON_SNACK, Map.of(ids.get("NM_SN_083"), half),
                    DINNER, Map.of(ids.get("NM_ST_022"), 3, ids.get("NM_PR_083"), 1,
                            ids.get("NM_VE_001"), 2, ids.get("NM_SO_006"), 2));
            var input = CpSatMealOptimizationEngine.SolverInputContext.builder()
                    .combinedType2(true).weightProfile(weights.findFirstByIsDefaultTrue().orElseThrow())
                    .candidates(dishes).activeSlots(slots).fixedServingsBySlot(fixed)
                    .forbiddenDishIdsBySlot(Map.of(BREAKFAST, sides))
                    .targetCaloriesKcal(BigDecimal.valueOf(1600)).targetNetCarbG(grams(1600, .55, 4))
                    .targetProteinG(grams(1600, .175, 4)).targetFatG(grams(1600, .275, 9)).build();
            var answer = engine.solveOptimalMealPlan(input);
            System.out.printf("REPORT_FIXED %d %s %d%n", half, answer.getStatus(),
                    answer.getBreakdown().getTotalDecisionVariables());
            if (half == 1) {
                assertEquals(SolverRunStatus.INFEASIBLE, answer.getStatus());
            } else {
                assertTrue(Set.of(SolverRunStatus.OPTIMAL, SolverRunStatus.FEASIBLE).contains(answer.getStatus()));
                assertEquals(10, answer.getSelectedDishes().size());
                for (var item : answer.getSelectedDishes()) {
                    var d = item.getDish();
                    assertEquals(fixed.get(item.getMealSlot()).get(d.getDishId()).intValue(), item.getServingScaledX2());
                    System.out.printf("REPORT_CHOICE %d %s %s %d%n", half, item.getMealSlot(), d.getCode(), item.getServingScaledX2());
                }
            }
        }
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
        snack.setReferenceGi(new BigDecimal("-0.01"));
        assertFalse(snack.supportsType2(day.getMaxGiAllowed()));
        snack.setReferenceGi(BigDecimal.ZERO);
        snack.setReferenceGlX100(0L);
        assertTrue(snack.supportsType2(BigDecimal.ZERO));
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
        assertEquals(99L, optimizer.generateOptimalDailyMealPlan(7L, auto).getMealsBySlot().get(MealSlot.AFTERNOON_SNACK).getFirst().getDishId());
        assertEquals(2L, optimizer.generateOptimalDailyMealPlan(7L, day).getMealsBySlot().get(MealSlot.AFTERNOON_SNACK).getFirst().getDishId());
        snack.setPreference(DishSolverDto.Preference.FAVORITE);
        assertEquals(2L, optimizer.generateOptimalDailyMealPlan(7L, auto).getMealsBySlot().get(MealSlot.AFTERNOON_SNACK).getFirst().getDishId());
        dishes.remove(neutral);
        snack.setPreference(DishSolverDto.Preference.DISLIKE);
        assertEquals(2L, optimizer.generateOptimalDailyMealPlan(7L, auto).getMealsBySlot().get(MealSlot.AFTERNOON_SNACK).getFirst().getDishId());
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
        assertEquals(22L, preferred.getMealsBySlot().get(MealSlot.AFTERNOON_SNACK).getFirst().getDishId());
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
            assertEquals(Set.of(BREAKFAST, LUNCH, MealSlot.AFTERNOON_SNACK, DINNER), meals.keySet());
            assertEquals(1, meals.get(MealSlot.AFTERNOON_SNACK).size());
            assertEquals(SNACK, meals.get(MealSlot.AFTERNOON_SNACK).getFirst().getDishRole());
            assertEquals(160, meals.get(MealSlot.AFTERNOON_SNACK).getFirst().getCaloriesKcal().intValueExact());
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

    @Test
    @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named = "energy.breakfast", matches = "true")
    void checkBreakfastAcrossWorkbookEnergyTargets() {
        loadWorkbook();
        for (int target : new int[]{2200, 2400, 2600, 2800, 3500}) {
            var request = workbookDay(target, false);
            var result = optimizer.generateOptimalDailyMealPlan(7L, request);
            var breakfast = result.getMealsBySlot().get(BREAKFAST);
            var snack = result.getMealsBySlot().get(MealSlot.AFTERNOON_SNACK);
            assertEquals(1, snack.size());
            assertEquals(1, breakfast.stream().filter(i -> i.getDishRole() == COMPOSITE_DISH).count());
            assertTrue(breakfast.size() <= 2);
            for (var item : breakfast) {
                assertNotEquals(snack.getFirst().getDishId(), item.getDishId());
                assertTrue(item.getServingScaledX2() == 2
                        || (item.getDishRole() == SNACK && item.getServingScaledX2() == 1));
            }
            assertTrue(result.getActualCaloriesKcal().compareTo(result.getMinEnergyKcal()) >= 0);
            assertTrue(result.getActualCaloriesKcal().compareTo(result.getMaxEnergyKcal()) <= 0);
            System.out.printf(Locale.ROOT, "BREAKFAST target=%d day=%.2f items=%s%n", target,
                    result.getActualCaloriesKcal(), breakfast.stream().map(i -> i.getDishCode()
                            + " x " + i.getServingMultiplier() + " (" + i.getCaloriesKcal() + " kcal)").toList());
        }
    }

    private void requireBreakfastSide() {
        // The separate snack is only available at 1.5 servings. A half side reaches 1760.
        var separate = dishes.get(1);
        separate.setMinServingX2(3);
        separate.setMaxServingX2(3);
        separate.setReferenceGlX100(200L);
        var side = dish(19, SNACK);
        side.setMinServingX2(1);
        side.setMaxServingX2(3);
        side.setSodiumX100(1200L);
        side.setCholesterolX100(600L);
        dishes.addFirst(side);
        day.setTargetCaloriesKcal(BigDecimal.valueOf(1760));
    }

    @Test void breakfastSideIsSavedOnceAndCanBeSwappedWithoutChangingTheSeparateSnack() {
        requireBreakfastSide();
        var result = optimizer.generateOptimalDailyMealPlan(7L, day);
        var breakfast = result.getMealsBySlot().get(BREAKFAST);
        assertEquals(2, breakfast.size());
        assertEquals(COMPOSITE_DISH, breakfast.getFirst().getDishRole());
        var side = breakfast.getLast();
        assertEquals(SNACK, side.getDishRole());
        assertEquals(19L, side.getDishId());
        assertEquals(1, side.getServingScaledX2());
        assertEquals(560, breakfast.stream().mapToInt(i -> i.getCaloriesKcal().intValueExact()).sum());
        assertEquals(1760, result.getActualCaloriesKcal().intValueExact());
        assertEquals(79, result.getActualTotalGl().intValueExact());
        assertEquals(6, result.getActualSodiumMg().intValueExact());
        assertEquals(3, result.getActualCholesterolMg().intValueExact());
        var separate = result.getMealsBySlot().get(MealSlot.AFTERNOON_SNACK).getFirst();
        assertEquals(2L, separate.getDishId());
        assertEquals(3, separate.getServingScaledX2());

        var saved = org.mockito.ArgumentCaptor.forClass(MealPlan.class);
        verify(plans).saveAndFlush(saved.capture());
        var plan = saved.getValue();
        when(plans.findById(42L)).thenReturn(Optional.of(plan));
        when(plans.findOwnedForUpdate(42L, 7L)).thenReturn(Optional.of(plan));
        var changes = new CheckedMealChangeService(plans, templates, weights, catalog, engine, executor);
        var replacement = dish(20, SNACK);
        replacement.setMinServingX2(1);
        replacement.setMaxServingX2(3);
        replacement.setEnergyX100(6000L);
        replacement.setReferenceGlX100(100L);
        dishes.add(replacement);
        var edit = CheckedMealChangeRequest.builder().expectedVersion(0L).itemId(side.getItemId())
                .newDishId(20L).newServingScaledX2(3).build();
        assertEquals(422, assertThrows(OptimizerBusinessException.class,
                () -> changes.preview(7L, 42L, edit)).getStatus().value());
        edit.setNewServingScaledX2(2);
        var preview = changes.preview(7L, 42L, edit);
        edit.setPreviewSignature(preview.getChangeSignature());
        var updated = changes.apply(7L, 42L, edit);
        assertEquals(1740, updated.getActualCaloriesKcal().intValueExact());
        assertEquals(76, updated.getActualTotalGl().intValueExact());
        assertEquals(0, updated.getActualSodiumMg().intValueExact());
        assertEquals(separate, updated.getMealsBySlot().get(MealSlot.AFTERNOON_SNACK).getFirst());
    }

    @Test void weeklyBreakfastSideMustAlsoRespectDailyGlycemicLoad() {
        requireBreakfastSide();
        var week = optimizer.generateWeeklyMealPlans(7L, day);
        assertEquals(7, week.size());
        for (var plan : week) {
            assertEquals(2, plan.getMealsBySlot().get(BREAKFAST).size());
            assertEquals(1, plan.getMealsBySlot().get(MealSlot.AFTERNOON_SNACK).size());
            assertEquals(1760, plan.getActualCaloriesKcal().intValueExact());
        }
        dishes.getFirst().setReferenceGlX100(1001L);
        rejected();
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

    @Test void skippedHistoryIsPreservedButNeverCountedWhenAnotherItemChanges() {
        optimizer.generateOptimalDailyMealPlan(7L, day);
        var saved = org.mockito.ArgumentCaptor.forClass(MealPlan.class);
        verify(plans).saveAndFlush(saved.capture());
        var plan = saved.getValue();
        var originalKcal = plan.getActualCaloriesKcal();
        var target = plan.getItems().stream().filter(i -> i.getDishRole() == PROTEIN_DISH).findFirst().orElseThrow();
        // A retired recipe is still present in old meal history, but absent from the current catalog.
        var skipped = new MealPlanItem();
        org.springframework.beans.BeanUtils.copyProperties(target, skipped);
        skipped.setId(999L);
        skipped.setDishId(999L);
        skipped.setStatus(MealItemStatus.SKIPPED);
        plan.setItems(new ArrayList<>(plan.getItems()));
        plan.getItems().add(skipped);
        when(plans.findById(42L)).thenReturn(Optional.of(plan));
        when(plans.findOwnedForUpdate(42L, 7L)).thenReturn(Optional.of(plan));
        dishes.add(dish(100, PROTEIN_DISH));
        var changes = new CheckedMealChangeService(plans, templates, weights, catalog, engine, executor);
        var input = CheckedMealChangeRequest.builder().expectedVersion(0L).itemId(skipped.getId())
                .newDishId(100L).newServingScaledX2(2).build();
        assertEquals(422, assertThrows(OptimizerBusinessException.class,
                () -> changes.preview(7L, 42L, input)).getStatus().value());
        input.setItemId(target.getId());
        var preview = changes.preview(7L, 42L, input);
        assertEquals(0, originalKcal.compareTo(preview.getActualCaloriesKcal()));
        assertTrue(preview.getMealsBySlot().get(target.getMealSlot()).stream()
                .anyMatch(i -> skipped.getId().equals(i.getItemId()) && i.getStatus() == MealItemStatus.SKIPPED));
        input.setPreviewSignature(preview.getChangeSignature());
        var updated = changes.apply(7L, 42L, input);
        assertEquals(0, originalKcal.compareTo(updated.getActualCaloriesKcal()));
        assertEquals(100L, target.getDishId());
        assertEquals(MealItemStatus.SKIPPED, skipped.getStatus());
        assertEquals(999L, skipped.getDishId());
    }

    @Test void existingDishCanKeepItsIdButNewRepeatsAreRankedLastAndNeedConfirmation() {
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
        assertEquals("100", ids.getLast());
        var confirmation = options.getLast().repeat();
        assertEquals("100", confirmation.dishId());
        assertEquals(plan.getPlanDate().minusDays(2), confirmation.occurrences().getFirst().date());
        assertTrue(options.stream().filter(o -> !o.dishId().equals("100")).allMatch(o -> o.repeat() == null));
        assertTrue(ids.contains("101"));
        assertTrue(ids.contains(target.getDishId().toString()));
        var changes = new CheckedMealChangeService(plans, templates, weights, catalog, engine, executor);
        var replacement = CheckedMealChangeRequest.builder().expectedVersion(0L).itemId(target.getId())
                .newDishId(100L).newServingScaledX2(2).build();
        assertEquals(422, assertThrows(OptimizerBusinessException.class,
                () -> changes.preview(7L, 42L, replacement)).getStatus().value());
        replacement.setRepeatConfirmation(confirmation);
        var checked = changes.preview(7L, 42L, replacement);
        replacement.setPreviewSignature(checked.getChangeSignature());
        replacement.setRepeatConfirmation(null);
        assertEquals(409, assertThrows(OptimizerBusinessException.class,
                () -> changes.apply(7L, 42L, replacement)).getStatus().value());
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

    @Test void lunchFishSwapRequiresConfirmationAndPreservesOtherMeals() {
        // Use the isolated solver fixture, never the demo account's saved plan.
        for (var dish : dishes) {
            if (dish.getRole() != PROTEIN_DISH) continue;
            boolean lunch = dish.getDishId() == 6L;
            dish.setValidMealSlots(EnumSet.of(lunch ? MealSlot.CatalogSlot.LUNCH : MealSlot.CatalogSlot.DINNER));
            if (lunch) dish.setNameVi("Cá hấp");
        }
        optimizer.generateOptimalDailyMealPlan(7L, day);
        var saved = org.mockito.ArgumentCaptor.forClass(MealPlan.class);
        verify(plans).saveAndFlush(saved.capture());
        var plan = saved.getValue();
        var fish = plan.getItems().stream().filter(i -> i.getMealSlot() == LUNCH && i.getDishId() == 6L)
                .findFirst().orElseThrow();
        assertEquals("Cá hấp", fish.getDishNameVi());
        var unchanged = plan.getItems().stream().filter(i -> !i.getId().equals(fish.getId()))
                .map(i -> List.of(i.getId(), i.getDishId(), i.getMealSlot(), i.getServingScaledX2())).toList();
        when(plans.findById(42L)).thenReturn(Optional.of(plan));
        when(plans.findOwnedForUpdate(42L, 7L)).thenReturn(Optional.of(plan));
        var chicken = dish(100, PROTEIN_DISH);
        chicken.setNameVi("Gà luộc");
        dishes.add(chicken);
        var changes = new CheckedMealChangeService(plans, templates, weights, catalog, engine, executor);
        var edit = CheckedMealChangeRequest.builder().expectedVersion(0L).itemId(fish.getId())
                .newDishId(100L).newServingScaledX2(2).build();
        var preview = changes.preview(7L, 42L, edit);
        assertTrue(preview.isValidationPassed());
        assertTrue(preview.getMealsBySlot().get(LUNCH).stream().anyMatch(i -> i.getDishId() == 100L));
        assertEquals(409, assertThrows(OptimizerBusinessException.class,
                () -> changes.apply(7L, 42L, edit)).getStatus().value());
        assertEquals(6L, fish.getDishId());
        assertEquals(0L, plan.getVersion());
        edit.setPreviewSignature(preview.getChangeSignature());
        assertTrue(changes.apply(7L, 42L, edit).isValidationPassed());
        assertEquals("Gà luộc", fish.getDishNameVi());
        assertEquals(1L, plan.getVersion());
        assertEquals(unchanged, plan.getItems().stream().filter(i -> !i.getId().equals(fish.getId()))
                .map(i -> List.of(i.getId(), i.getDishId(), i.getMealSlot(), i.getServingScaledX2())).toList());
        assertEquals(409, assertThrows(OptimizerBusinessException.class,
                () -> changes.apply(7L, 42L, edit)).getStatus().value());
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
        assertEquals(1, preview.getMealsBySlot().get(MealSlot.AFTERNOON_SNACK).size());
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
        var snacks = applied.getMealsBySlot().get(MealSlot.AFTERNOON_SNACK);
        assertEquals(1, snacks.size());
        assertEquals(role == SNACK ? 100L : 2L, snacks.getFirst().getDishId());
        assertEquals(100L, original.getDishId());
    }
}
