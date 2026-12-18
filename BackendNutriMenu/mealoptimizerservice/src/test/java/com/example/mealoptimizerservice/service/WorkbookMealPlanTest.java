package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.client.FoodCatalogIntegrationClient;
import com.example.mealoptimizerservice.client.MealAccountClient;
import com.example.mealoptimizerservice.entity.enums.EnergyBand;
import com.example.mealoptimizerservice.dto.request.GenerateMealPlanRequestDTO;
import com.example.mealoptimizerservice.dto.request.GenerateDailyMealRequest;
import com.example.mealoptimizerservice.entity.enums.DishRole;
import com.example.mealoptimizerservice.entity.enums.MealSlot;
import com.example.mealoptimizerservice.entity.enums.MedicalTag;
import com.example.mealoptimizerservice.entity.enums.SolverRunStatus;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import com.example.mealoptimizerservice.dto.request.SwapMealRequestDTO;
import com.example.mealoptimizerservice.dto.response.MealPlanResponse;
import com.example.mealoptimizerservice.dto.response.MealPlanItemResponse;
import com.example.mealoptimizerservice.dao.repository.SolverWeightProfileRepository;
import com.example.mealoptimizerservice.dao.repository.MealSlotTemplateRepository;
import java.util.Locale;
import java.util.HashSet;
import java.util.List;
import java.util.stream.Collectors;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@EnabledIfEnvironmentVariable(named = "WORKBOOK_CATALOG_TEST_URL", matches = "http://.+")
@EnabledIfEnvironmentVariable(named = "OPTIMIZER_TEST_DB_URL", matches = "jdbc:postgresql://.+")
@SpringBootTest(properties = {"spring.datasource.url=${OPTIMIZER_TEST_DB_URL}",
        "app.services.food-catalog-url=${WORKBOOK_CATALOG_TEST_URL}"})
@Transactional
class WorkbookMealPlanTest {
    @Autowired FoodCatalogIntegrationClient catalog;
    @Autowired MealOptimizerService optimizer;
    @Autowired PersonalMealPlanService personal;
    @MockitoBean MealAccountClient accounts;
    @Autowired jakarta.persistence.EntityManager entityManager;

    @Autowired ReplacementService replacements;
    @Autowired MealSlotTemplateRepository templates;
    @Autowired SolverWeightProfileRepository profiles;

    private void profile(int target) {
        var profile = new MealAccountClient.Profile(32, "male", BigDecimal.valueOf(170), BigDecimal.valueOf(62),
                "light", "gain", Set.of(), Set.of(), true, false, false, true,
                3L, new MealAccountClient.WeightEnergy(target));
        when(accounts.account("test-week")).thenReturn(new MealAccountClient.MealAccount(90206L, profile, Map.of()));
    }

    @Test void standardTemplatesCoverEverySlotAndShareTheCatalogPool() {
        var profile = profiles.findFirstByIsDefaultTrue().orElseThrow();
        assertEquals(List.of(30L, 180L, 45L, 30L, 50L), List.of(profile.getWeightCalorieDeviation(),
                profile.getWeightCarbDeviation(), profile.getWeightProteinFatDeviation(),
                profile.getWeightFiberBonus(), profile.getWeightPreferenceBonus()));
        for (var band : EnergyBand.values()) {
            var rows = templates.findByTemplateCodeOrderByIdAsc(band.templateCode());
            assertEquals(band.slots(), rows.stream().map(t -> t.getMealSlot()).collect(Collectors.toSet()));
            assertEquals(100, rows.stream().mapToInt(t -> t.getCalorieRatioPct().intValueExact()).sum());
            var candidates = catalog.combinedType2Candidates(null, BigDecimal.valueOf(55),
                    Set.of(), Set.of(), band.slots(), false);
            assertEquals(507, candidates.stream().map(d -> d.getCode()).distinct().count());
            assertTrue(candidates.stream().allMatch(d -> d.getCode().startsWith("NM_")));
            System.out.printf("POOL %s %d eligible, %d snacks%n", band, candidates.size(),
                    candidates.stream().filter(d -> d.getRole() == DishRole.SNACK).count());
        }
    }

    @ParameterizedTest
    @ValueSource(ints = {1200,1500,1800,1801,2000,2306,2500,2501,2800,3000,3500})
    void generatesAndReloadsEachEnergyBand(int target) {
        generateAndCheck(target, 1);
    }

    @ParameterizedTest
    @ValueSource(ints = {1600,2306,2800})
    void generatesAndReloadsSevenDaysWithoutAPinnedDish(int target) {
        generateAndCheck(target, 7);
    }

    private void generateAndCheck(int target, int days) {
        profile(target);
        var band = EnergyBand.forKcal(target);
        var start = LocalDate.of(2026, 12, 17);
        long before = System.nanoTime();
        var created = personal.generate("test-week", new GenerateMealPlanRequestDTO(start, days, 3L, null));
        long elapsedMs = (System.nanoTime() - before) / 1_000_000;
        assertEquals(days, created.size());
        assertTrue(elapsedMs < 90_000, "Request exceeded the client timeout");
        entityManager.clear();
        for (int i = 0; i < days; i++) {
            var plan = optimizer.getMealPlanDetail(90206L, Long.valueOf(created.get(i).id()));
            assertEquals(start.plusDays(i), plan.getPlanDate());
            assertEquals(band.slots(), plan.getMealsBySlot().keySet());
            assertEquals(band.templateCode(), plan.getTemplateCode());
            assertEquals(band.slots().stream().map(slot -> slot.name().toLowerCase(Locale.ROOT)).collect(Collectors.toSet()),
                    created.get(i).getSummary().byMeal().keySet());
            assertEquals(0, band.carbG(target).compareTo(plan.getTargetNetCarbG()));
            assertEquals(0, band.proteinG(target).compareTo(plan.getTargetProteinG()));
            assertEquals(0, band.fatG(target).compareTo(plan.getTargetFatG()));
            assertEquals(3, plan.getEnergyTolerancePct());
            assertTrue(plan.getActualCaloriesKcal().compareTo(BigDecimal.valueOf(target * 97L, 2)) >= 0);
            assertTrue(plan.getActualCaloriesKcal().compareTo(BigDecimal.valueOf(target * 103L, 2)) <= 0);
            assertTrue(plan.getActualTotalGl().compareTo(BigDecimal.valueOf(80)) <= 0);
            assertTrue(plan.getActualSodiumMg().compareTo(BigDecimal.valueOf(2000)) < 0);
            assertTrue(plan.getActualCholesterolMg().compareTo(BigDecimal.valueOf(300)) < 0);
            var seen = new HashSet<Long>();
            plan.getMealsBySlot().forEach((slot, items) -> {
                if (slot.isSnack()) {
                    assertEquals(1, items.size());
                    assertEquals(DishRole.SNACK, items.getFirst().getDishRole());
                }
                for (var item : items) {
                    assertTrue(item.getDishCode().startsWith("NM_"));
                    if (item.getDishRole() != DishRole.MAIN_STARCH) assertTrue(seen.add(item.getDishId()));
                }
            });
            report(target, days, i + 1, elapsedMs, plan);
        }
    }

    static void report(int target, int days, int day, long elapsedMs, MealPlanResponse plan) {
        double kcal = plan.getActualCaloriesKcal().doubleValue();
        var shares = plan.getMealsBySlot().entrySet().stream().map(e -> {
            double energy = e.getValue().stream().map(MealPlanItemResponse::getCaloriesKcal)
                    .reduce(BigDecimal.ZERO, BigDecimal::add).doubleValue();
            return String.format(Locale.ROOT, "%s=%.4f", e.getKey(), 100 * energy / kcal);
        }).collect(Collectors.joining(","));
        System.out.printf(Locale.ROOT, "BAND_TEST %d %d %d %d %.2f %.4f %.4f %.4f %.2f %.2f %.2f %d %d %s%n",
                target, days, day, plan.getMealsBySlot().size(), kcal,
                400 * plan.getActualNetCarbG().doubleValue() / kcal, 400 * plan.getActualProteinG().doubleValue() / kcal,
                900 * plan.getActualFatG().doubleValue() / kcal, plan.getActualTotalGl(), plan.getActualSodiumMg(),
                plan.getActualCholesterolMg(), plan.getSolveTimeMs(), elapsedMs, shares);
    }

    @Test void allThreeSnacksCanBePreviewedAndSwappedIndependently() {
        profile(2800);
        var created = personal.generate("test-week", new GenerateMealPlanRequestDTO(
                LocalDate.of(2026, 12, 17), 1, 3L, null)).getFirst();
        var intent = new ReplacementService.Intent(false, true, false, null, null, null, null, null, null);
        for (var slot : EnergyBand.HIGH.slots()) {
            if (!slot.isSnack()) continue;
            var old = created.items().stream().filter(i -> i.meal().equalsIgnoreCase(slot.name())).findFirst().orElseThrow();
            var options = replacements.options("test-week", Long.parseLong(created.id()),
                    new ReplacementService.Request(created.version(), 3L, Long.valueOf(old.id()), intent));
            assertFalse(options.isEmpty(), slot.name());
            var choice = options.getFirst();
            var preview = personal.change("test-week", Long.parseLong(created.id()), new SwapMealRequestDTO(
                    created.version(), 3, old.id(), choice.dishId(), choice.amount().doubleValue(), null), true);
            var saved = personal.change("test-week", Long.parseLong(created.id()), new SwapMealRequestDTO(
                    created.version(), 3, old.id(), choice.dishId(), choice.amount().doubleValue(), preview.changeSignature()), false);
            entityManager.clear();
            var reloaded = personal.list("test-week").stream().filter(plan -> plan.id().equals(saved.id())).findFirst().orElseThrow();
            assertEquals(created.items().size(), reloaded.items().size());
            for (var row : created.items()) {
                var next = reloaded.items().stream().filter(i -> i.id().equals(row.id())).findFirst().orElseThrow();
                assertEquals(row.meal(), next.meal());
                assertEquals(row.id().equals(old.id()) ? choice.dishId() : row.dishId(), next.dishId());
            }
            created = reloaded;
        }
    }

    @Test
    void savedPlanKeepsTheThreePercentPolicyAndRoundedItemTotals() {
        var request = GenerateDailyMealRequest.builder().planDate(LocalDate.of(2030, 1, 2))
                .generalReference(true).combinedType2(true).enableRandomPerturbation(false)
                .targetCaloriesKcal(java.math.BigDecimal.valueOf(2306))
                .templateCode(EnergyBand.MEDIUM.templateCode())
                .targetNetCarbG(EnergyBand.MEDIUM.carbG(2306))
                .targetProteinG(EnergyBand.MEDIUM.proteinG(2306))
                .targetFatG(EnergyBand.MEDIUM.fatG(2306))
                .patientContraindications(Set.of(MedicalTag.HIGH_GI, MedicalTag.HIGH_GL)).build();
        var created = optimizer.generateOptimalDailyMealPlan(90123L, request);
        entityManager.clear();
        var plan = optimizer.getMealPlanDetail(90123L, created.getPlanId());
        var breakfast = plan.getMealsBySlot().get(MealSlot.BREAKFAST);
        org.assertj.core.api.Assertions.assertThat(breakfast).usingRecursiveComparison()
                .withComparatorForType(BigDecimal::compareTo, BigDecimal.class)
                .isEqualTo(created.getMealsBySlot().get(MealSlot.BREAKFAST));
        assertEquals(DishRole.COMPOSITE_DISH, breakfast.getFirst().getDishRole());
        assertEquals(2, breakfast.getFirst().getServingScaledX2());
        var snack = plan.getMealsBySlot().get(MealSlot.AFTERNOON_SNACK);
        assertEquals(1, snack.size());
        if (breakfast.size() > 1) {
            assertEquals(2, breakfast.size());
            var side = breakfast.getLast();
            assertEquals(DishRole.SNACK, side.getDishRole());
            assertTrue(Set.of(1, 2).contains(side.getServingScaledX2()));
            assertNotEquals(snack.getFirst().getDishId(), side.getDishId());
        }
        assertEquals(2, plan.getEnergyPolicyVersion());
        assertEquals(3, plan.getEnergyTolerancePct());
        assertEquals(0, plan.getMinEnergyKcal().compareTo(new java.math.BigDecimal("2236.82")));
        assertEquals(0, plan.getMaxEnergyKcal().compareTo(new java.math.BigDecimal("2375.18")));
        var sum = plan.getMealsBySlot().values().stream().flatMap(java.util.Collection::stream)
                .map(item -> item.getCaloriesKcal()).reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
        assertEquals(0, sum.compareTo(plan.getActualCaloriesKcal()));
        assertTrue(sum.compareTo(plan.getMinEnergyKcal()) >= 0 && sum.compareTo(plan.getMaxEnergyKcal()) <= 0);
        System.out.printf("Saved workbook plan %s kcal, GL %s, %d meals%n",
                sum, plan.getActualTotalGl(), plan.getMealsBySlot().size());
    }

    @Test
    void zeroGiEggsStillRespectDailyCholesterol() {
        var request = GenerateDailyMealRequest.builder().planDate(LocalDate.of(2030, 1, 3))
                .generalReference(true).combinedType2(true).enableRandomPerturbation(false).build();
        var candidates = catalog.combinedType2Candidates(null, request.getMaxGiAllowed(),
                Set.of(), Set.of(), EnumSet.allOf(MealSlot.class), false);
        for (String code : Set.of("NM_PR_026", "NM_PR_028", "NM_PR_029")) {
            var egg = candidates.stream().filter(d -> code.equals(d.getCode())).findFirst().orElseThrow();
            assertEquals(0, egg.getReferenceGi().signum());
            assertEquals(0L, egg.getReferenceGlX100());
            var plan = optimizer.executeDryRunSandbox(request.toBuilder().includeDishId(egg.getDishId()).build());
            if (!code.equals("NM_PR_026")) {
                // Even the smallest portion of duck or quail eggs exceeds the daily limit.
                assertTrue(egg.getMinServingX2() * egg.getCholesterolX100() >= 300 * 200);
                assertEquals(SolverRunStatus.INFEASIBLE, plan.getSolverStatus(), code);
                continue;
            }
            var item = plan.getMealsBySlot().values().stream().flatMap(java.util.Collection::stream)
                    .filter(d -> code.equals(d.getDishCode())).findFirst().orElseThrow();
            assertEquals(1, item.getServingScaledX2());
            assertEquals(0, item.getGlycemicLoad().signum());
            assertTrue(plan.getActualTotalGl().compareTo(BigDecimal.valueOf(80)) <= 0);
            assertTrue(plan.getActualSodiumMg().compareTo(BigDecimal.valueOf(2000)) < 0);
            assertTrue(plan.getActualCholesterolMg().compareTo(BigDecimal.valueOf(300)) < 0);
        }
    }

    @Test
    void fourMealsUseOnlyWorkbookRecipes() {
        var request = GenerateDailyMealRequest.builder().planDate(LocalDate.of(2030, 1, 1))
                .generalReference(true).combinedType2(true).enableRandomPerturbation(false)
                .patientContraindications(Set.of(MedicalTag.HIGH_GI, MedicalTag.HIGH_GL)).build();
        var plan = optimizer.executeDryRunSandbox(request);
        assertTrue(Set.of(SolverRunStatus.OPTIMAL, SolverRunStatus.FEASIBLE).contains(plan.getSolverStatus()),
                () -> "Solver returned " + plan.getSolverStatus());
        assertEquals(EnergyBand.LOW.slots(), plan.getMealsBySlot().keySet());
        plan.getMealsBySlot().forEach((slot, items) -> {
            assertFalse(items.isEmpty());
            items.forEach(item -> {
                assertTrue(item.getDishCode().startsWith("NM_"));
                assertNotNull(item.getGlycemicLoad());
            });
        });
        System.out.printf("Workbook plan %s, %s kcal, GL %s, dishes %s%n", plan.getSolverStatus(),
                plan.getActualCaloriesKcal(), plan.getActualTotalGl(), plan.getMealsBySlot().values().stream()
                        .flatMap(java.util.List::stream).map(item -> item.getDishCode()).toList());
    }
}
