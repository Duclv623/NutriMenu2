package com.example.mealoptimizerservice.service;

import com.example.mealoptimizerservice.dto.request.GenerateDailyMealRequest;
import com.example.mealoptimizerservice.entity.enums.MealSlot;
import com.example.mealoptimizerservice.entity.enums.MedicalTag;
import com.example.mealoptimizerservice.entity.enums.SolverRunStatus;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.EnumSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named = "WORKBOOK_CATALOG_TEST_URL", matches = "http://.+")
@EnabledIfEnvironmentVariable(named = "OPTIMIZER_TEST_DB_URL", matches = "jdbc:postgresql://.+")
@SpringBootTest(properties = {"spring.datasource.url=${OPTIMIZER_TEST_DB_URL}",
        "app.services.food-catalog-url=${WORKBOOK_CATALOG_TEST_URL}"})
@Transactional
class WorkbookMealPlanTest {
    @Autowired MealOptimizerService optimizer;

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
