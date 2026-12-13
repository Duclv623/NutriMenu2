package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.config.CatalogMealAssignmentUpdater;
import com.example.foodcatalogservice.dao.repository.*;
import com.example.foodcatalogservice.dto.request.CandidateFilterRequest;
import com.example.foodcatalogservice.entity.Dish;
import com.example.foodcatalogservice.entity.enums.*;
import com.example.foodcatalogservice.exception.BusinessRuleException;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.lang.reflect.Proxy;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.BiFunction;

import static org.junit.jupiter.api.Assertions.*;

class CatalogMealPolicyTest {
    private final ObjectMapper json = new ObjectMapper();
    private final CatalogMealPolicy meals = new CatalogMealPolicy(json);

    CatalogMealPolicyTest() throws Exception {}

    private DishRepository repository(BiFunction<String, Object[], Object> calls) {
        return (DishRepository) Proxy.newProxyInstance(DishRepository.class.getClassLoader(),
                new Class<?>[]{DishRepository.class}, (proxy, method, args) -> calls.apply(method.getName(), args));
    }

    @Test
    void separatesBreakfastSnacksAndLunchDinner() {
        assertEquals(Set.of(MealSlot.BREAKFAST), meals.forCatalog("Phở gà", DishRole.COMPOSITE_DISH));
        assertEquals(Set.of(MealSlot.LUNCH, MealSlot.DINNER), meals.forCatalog("Cơm gà", DishRole.COMPOSITE_DISH));
        assertEquals(Set.of(MealSlot.LUNCH, MealSlot.DINNER), meals.forCatalog("Dê nạc hấp gừng", DishRole.PROTEIN_DISH));
        assertEquals(Set.of(MealSlot.SNACK), meals.forCatalog("Ổi tươi cắt miếng", DishRole.SNACK));
    }

    @Test
    void rejectsConflictingWritesAndAcceptsOneLegacySnackGroup() {
        assertThrows(BusinessRuleException.class, () -> meals.validate(Set.of(MealSlot.BREAKFAST, MealSlot.LUNCH)));
        assertThrows(BusinessRuleException.class, () -> meals.validate(Set.of(MealSlot.BREAKFAST, MealSlot.SNACK)));
        assertThrows(BusinessRuleException.class, () -> meals.validate(Set.of(MealSlot.LUNCH, MealSlot.SNACK)));
        assertEquals(Set.of(MealSlot.SNACK), meals.validate(Set.of(MealSlot.SNACK)));
        assertEquals(Set.of(MealSlot.LUNCH, MealSlot.DINNER), meals.validate(Set.of(MealSlot.LUNCH, MealSlot.DINNER)));
    }

    @Test
    void everySourceRecordProducesAValidMealGroup() throws Exception {
        int count = 0;
        for (String resource : List.of("nin-dishes.json", "team-recipes.json")) {
            try (var input = new ClassPathResource("catalog/" + resource).getInputStream()) {
                var root = json.readTree(input);
                var records = root.isArray() ? root : root.path("dishes");
                for (var row : records) {
                    var role = row.path("role").isNull() ? null : DishRole.valueOf(row.path("role").asText());
                    var slots = meals.forCatalog(row.path(root.isArray() ? "nameVi" : "name").asText(), role);
                    if (role != null) assertEquals(slots, meals.validate(slots), row.path("code").asText());
                    else assertTrue(slots.isEmpty());
                    count++;
                }
            }
        }
        assertTrue(count > 1000);
    }

    @Test
    void reconcilesExistingSeededRowsWithoutChangingPersonalRecipes() {
        var breakfast = Dish.builder().code("NIN_TEST").nameVi("Phở gà")
                .nutritionBasis(Dish.NIN_SOURCE_PORTION).dishRole(DishRole.COMPOSITE_DISH)
                .mealSlots(new HashSet<>(Set.of(MealSlot.BREAKFAST, MealSlot.LUNCH, MealSlot.DINNER))).build();
        var main = Dish.builder().code("NHOM_TEST").source("NHOM_RECIPE").nameVi("Dê nạc hấp gừng")
                .dishRole(DishRole.PROTEIN_DISH)
                .mealSlots(new HashSet<>(Set.of(MealSlot.BREAKFAST, MealSlot.LUNCH, MealSlot.DINNER))).build();
        var snack = Dish.builder().code("QA_SNACK").nameVi("Sữa chua").dishRole(DishRole.SNACK)
                .mealSlots(new HashSet<>(Set.of(MealSlot.SNACK))).build();
        var personal = Dish.builder().code("PERSONAL").nameVi("Món riêng").createdByUserId(12L)
                .mealSlots(new HashSet<>(Set.of(MealSlot.BREAKFAST))).build();
        var unclassified = Dish.builder().code("NIN_UNCLASSIFIED").nameVi("Món chưa phân loại")
                .nutritionBasis(Dish.NIN_SOURCE_PORTION).dishRole(DishRole.COMPOSITE_DISH)
                .nutritionQualityJson("{\"planningRoleInferred\":false}").build();
        var flushes = new AtomicInteger();
        var repository = repository((method, args) -> switch (method) {
            case "findAll" -> List.of(breakfast, main, snack, personal, unclassified);
            case "flush" -> { flushes.incrementAndGet(); yield null; }
            default -> throw new UnsupportedOperationException(method);
        });
        var jdbc = new JdbcTemplate() {
            @Override public void execute(String sql) { assertTrue(sql.contains("pg_advisory_xact_lock")); }
        };
        var updater = new CatalogMealAssignmentUpdater(repository, meals, jdbc, json);
        updater.updateAssignments();
        updater.updateAssignments();
        assertEquals(Set.of(MealSlot.BREAKFAST), breakfast.getMealSlots());
        assertEquals(Set.of(MealSlot.LUNCH, MealSlot.DINNER), main.getMealSlots());
        assertEquals(Set.of(MealSlot.SNACK), snack.getMealSlots());
        assertEquals(Set.of(MealSlot.BREAKFAST), personal.getMealSlots());
        assertTrue(unclassified.getMealSlots().isEmpty());
        assertEquals(2, flushes.get());
    }

    @Test
    void solverQueryAndDtoKeepTheStoredBreakfastAssignment() throws Exception {
        var dish = Dish.builder().id(1L).code("NIN_BULK_HAN_111022").nameVi("Phở gà")
                .nutritionBasis(Dish.NIN_SOURCE_PORTION).dishRole(DishRole.COMPOSITE_DISH)
                .mealSlots(Set.of(MealSlot.BREAKFAST)).catalogUse("type2").nutritionQualityJson("""
                        {"type2ReferenceEligible":true,"missingFields":[],"glycemicEvidence":{
                        "status":"COMPARABLE_PUBLISHED_GI","reference":{"gi":45},"screeningGl":13.5}}
                        """)
                .caloriesKcal(BigDecimal.valueOf(300)).netCarbG(BigDecimal.valueOf(30))
                .proteinG(BigDecimal.TEN).fatG(BigDecimal.TEN).build();
        dish.syncScaledValuesForCpSat();
        var queries = new AtomicInteger();
        var repository = repository((method, args) -> {
            assertEquals("findNinCandidates", method);
            assertEquals(Set.of(MealSlot.BREAKFAST), args[0]);
            assertEquals(false, args[1]);
            queries.incrementAndGet();
            return List.of(dish);
        });
        var glycemia = new CatalogGlycemia(json);
        var selection = new CatalogSelection(new JdbcTemplate(), json);
        var service = new FoodCatalogService(repository, selection, meals, null, null, null, json, new CatalogAllergens(json), glycemia);
        var request = CandidateFilterRequest.builder().generalReference(true).type2Reference(true)
                .excludedMedicalTags(Set.of()).requiredMealSlots(Set.of(MealSlot.BREAKFAST)).build();
        var result = service.getCandidateDishesForSolver(request);
        assertEquals(1, result.size());
        assertEquals(Set.of(MealSlot.BREAKFAST), result.getFirst().getValidMealSlots());
        assertEquals(1, queries.get());
    }
}
