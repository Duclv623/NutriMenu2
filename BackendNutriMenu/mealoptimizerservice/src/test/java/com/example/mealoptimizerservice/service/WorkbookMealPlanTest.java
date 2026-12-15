package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.client.MealAccountClient;
import com.example.mealoptimizerservice.dto.request.GenerateMealPlanRequestDTO;
import com.example.mealoptimizerservice.dto.request.GenerateDailyMealRequest;
import com.example.mealoptimizerservice.entity.enums.MealSlot;
import com.example.mealoptimizerservice.entity.enums.MedicalTag;
import com.example.mealoptimizerservice.entity.enums.SolverRunStatus;
import org.junit.jupiter.api.Test;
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
    @Autowired MealOptimizerService optimizer;
    @Autowired PersonalMealPlanService personal;
    @MockitoBean MealAccountClient accounts;
    @Autowired jakarta.persistence.EntityManager entityManager;

    @Test
    void generatesAndReloadsSevenDaysAt2306WithoutAPinnedDish() {
        var profile = new MealAccountClient.Profile(32, "male", BigDecimal.valueOf(170), BigDecimal.valueOf(62),
                "light", "gain", Set.of(), Set.of(), true, false, false, true,
                3L, new MealAccountClient.WeightEnergy(2306));
        when(accounts.account("test-week")).thenReturn(new MealAccountClient.MealAccount(90206L, profile, Map.of()));
        var start = LocalDate.of(2026, 12, 17);
        long before = System.nanoTime();
        var created = personal.generate("test-week", new GenerateMealPlanRequestDTO(start, 7, 3L, null));
        long elapsedMs = (System.nanoTime() - before) / 1_000_000;
        assertEquals(7, created.size());
        assertTrue(elapsedMs < 90_000, "Weekly request exceeded the client timeout");
        entityManager.clear();
        for (int i = 0; i < created.size(); i++) {
            var plan = optimizer.getMealPlanDetail(90206L, Long.valueOf(created.get(i).id()));
            assertEquals(start.plusDays(i), plan.getPlanDate());
            assertEquals(4, plan.getMealsBySlot().size());
            assertEquals(3, plan.getEnergyTolerancePct());
            assertTrue(plan.getActualCaloriesKcal().compareTo(new BigDecimal("2236.82")) >= 0);
            assertTrue(plan.getActualCaloriesKcal().compareTo(new BigDecimal("2375.18")) <= 0);
            assertTrue(plan.getActualTotalGl().compareTo(BigDecimal.valueOf(80)) <= 0);
            assertTrue(plan.getActualSodiumMg().compareTo(BigDecimal.valueOf(2000)) < 0);
            assertTrue(plan.getActualCholesterolMg().compareTo(BigDecimal.valueOf(300)) < 0);
            System.out.printf("WEEK %s %s kcal %dms%n", plan.getPlanDate(), plan.getActualCaloriesKcal(), plan.getSolveTimeMs());
        }
        System.out.printf("WEEK request %dms%n", elapsedMs);
    }

    @Test
    void savedPlanKeepsTheThreePercentPolicyAndRoundedItemTotals() {
        var request = GenerateDailyMealRequest.builder().planDate(LocalDate.of(2030, 1, 2))
                .generalReference(true).combinedType2(true).enableRandomPerturbation(false)
                .targetCaloriesKcal(java.math.BigDecimal.valueOf(2306))
                .targetNetCarbG(new java.math.BigDecimal("317.1"))
                .targetProteinG(new java.math.BigDecimal("100.9"))
                .targetFatG(new java.math.BigDecimal("70.5"))
                .patientContraindications(Set.of(MedicalTag.HIGH_GI, MedicalTag.HIGH_GL)).build();
        var created = optimizer.generateOptimalDailyMealPlan(90123L, request);
        entityManager.clear();
        var plan = optimizer.getMealPlanDetail(90123L, created.getPlanId());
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
    void fourMealsUseOnlyWorkbookRecipes() {
        var request = GenerateDailyMealRequest.builder().planDate(LocalDate.of(2030, 1, 1))
                .generalReference(true).combinedType2(true).enableRandomPerturbation(false)
                .patientContraindications(Set.of(MedicalTag.HIGH_GI, MedicalTag.HIGH_GL)).build();
        var plan = optimizer.executeDryRunSandbox(request);
        assertTrue(Set.of(SolverRunStatus.OPTIMAL, SolverRunStatus.FEASIBLE).contains(plan.getSolverStatus()),
                () -> "Solver returned " + plan.getSolverStatus());
        assertEquals(EnumSet.allOf(MealSlot.class), plan.getMealsBySlot().keySet());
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
