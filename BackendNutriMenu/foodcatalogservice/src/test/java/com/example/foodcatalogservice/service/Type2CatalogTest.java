package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.config.NinCatalogSeeder;
import com.example.foodcatalogservice.config.TeamRecipeSeeder;
import com.example.foodcatalogservice.dao.repository.*;
import com.example.foodcatalogservice.dto.DishSolverDto;
import com.example.foodcatalogservice.dto.request.CandidateFilterRequest;
import com.example.foodcatalogservice.entity.*;
import com.example.foodcatalogservice.entity.enums.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.json.JsonMapper;
import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class Type2CatalogTest {
    @Test void solverScalesCurrentNutrientsWithoutPersistingOrRefreshingTheDish() {
        var repository = mock(DishRepository.class);
        var catalog = new FoodCatalogService(repository, null, null, null, null, null, null, null, null);
        var dish = Dish.builder().id(1L)
                .caloriesKcal(new BigDecimal("123.45")).netCarbG(new BigDecimal("12.34"))
                .fiberG(new BigDecimal("0.05")).proteinG(new BigDecimal("4.25"))
                .fatG(new BigDecimal("2.14")).glycemicLoad(new BigDecimal("1.55"))
                .sodiumMg(new BigDecimal("301.95")).cholesterolMg(new BigDecimal("9.04")).build();
        when(repository.findById(1L)).thenReturn(Optional.of(dish));

        var dto = catalog.getSingleSolverDto(1L, null, false);
        assertEquals(1235L, dto.getCaloriesX10());
        assertEquals(123L, dto.getNetCarbX10());
        assertEquals(1L, dto.getFiberX10());
        assertEquals(43L, dto.getProteinX10());
        assertEquals(21L, dto.getFatX10());
        assertEquals(16L, dto.getGlX10());
        assertEquals(3020L, dto.getSodiumX10());
        assertEquals(90L, dto.getCholesterolX10());

        dish.setCaloriesKcal(new BigDecimal("99.99"));
        dish.setFiberG(null);
        dish.setGlycemicLoad(null);
        dish.setSodiumMg(null);
        dish.setCholesterolMg(null);
        var legacy = catalog.getSingleSolverDto(1L, null, false);
        assertEquals(1000L, legacy.getCaloriesX10());
        assertEquals(0L, legacy.getFiberX10());
        assertTrue(legacy.isFiberUnavailable());
        assertEquals(0L, legacy.getGlX10());
        assertEquals(0L, legacy.getSodiumX10());
        assertEquals(0L, legacy.getCholesterolX10());

        dish.setSource("NHOM_RECIPE");
        assertNull(catalog.getSingleSolverDto(1L, null, false).getFiberX10());
        dish.setSource(null);
        dish.setNutritionBasis("INGREDIENT_SUM_PER_SERVING");
        var recipe = catalog.getSingleSolverDto(1L, null, false);
        assertNull(recipe.getFiberX10());
        assertNull(recipe.getGlX10());
        assertNull(recipe.getSodiumX10());
        assertNull(recipe.getCholesterolX10());
    }

    @Test void legacySnackFiltersCollapseToOneSlot() {
        var json = JsonMapper.builder().build();
        var request = json.readValue("""
                {"requiredMealSlots":["MORNING_SNACK","AFTERNOON_SNACK","SNACK"]}
                """, CandidateFilterRequest.class);
        assertEquals(Set.of(MealSlot.SNACK), request.getRequiredMealSlots());
        assertEquals("[\"SNACK\"]", json.writeValueAsString(request.getRequiredMealSlots()));
        assertEquals(4, MealSlot.values().length);
    }

    @Test void libraryAndSolverUseTheSameServingEvidence() throws Exception {
        var json = JsonMapper.builder().build();
        var selection = new CatalogSelection(null, json);
        var meals = new CatalogMealPolicy(json);
        Set<String> approved = new HashSet<>();
        try (var stream = getClass().getResourceAsStream("/legacy/approved-dishes.json")) {
            json.readTree(stream).path("type2").forEach(item -> approved.add(item.asText()));
        }
        var repository = mock(DishRepository.class);
        var ingredients = mock(IngredientRepository.class);
        var jdbc = mock(JdbcTemplate.class);
        var preferences = mock(UserFoodPreferenceRepository.class);
        var service = new FoodCatalogService(repository, selection, meals, ingredients, preferences, null, json, new CatalogAllergens(json), new CatalogGlycemia(json));
        var team = new ArrayList<Dish>();
        var nin = new ArrayList<Dish>();
        when(ingredients.save(any())).thenAnswer(call -> call.getArgument(0));
        when(repository.saveAndFlush(any())).thenAnswer(call -> {
            Dish dish = call.getArgument(0);
            team.add(dish);
            return dish;
        });
        when(repository.saveAll(anyList())).thenAnswer(call -> {
            List<Dish> dishes = call.getArgument(0);
            nin.addAll(dishes);
            return dishes;
        });
        new NinCatalogSeeder(repository, jdbc, json, meals).run();
        assertEquals("UNSPECIFIED_SOURCE_CARBS", json.readTree(nin.getFirst().getNutritionQualityJson())
                .path("carbohydrateDefinition").asText());
        new TeamRecipeSeeder(jdbc, json, ingredients, repository, meals).run();
        when(repository.findPlanningRecipes()).thenReturn(team);
        when(repository.findNinCandidates(anySet(), eq(false), anySet())).thenReturn(nin);
        var library = new ArrayList<>(nin);
        library.addAll(team);
        Set<Long> expected = new HashSet<>();
        long id = 0;
        for (var dish : library) {
            dish.setId(++id);
            if (approved.contains(dish.getCode())) dish.setCatalogUse("type2");
            if (dish.getDishRole() == DishRole.SNACK)
                assertEquals(Set.of(MealSlot.SNACK), dish.getMealSlots(), dish.getCode());
            else assertFalse(dish.getMealSlots().contains(MealSlot.SNACK), dish.getCode());
            if (!selection.isType2(dish)) continue;
            when(repository.findById(id)).thenReturn(Optional.of(dish));
            var detail = service.getVisibleDish(7L, id);
            assertEquals("type2", detail.getCatalogUse());
            if (detail.isType2PlanEligible()) expected.add(id);
        }
        var filter = CandidateFilterRequest.builder().generalReference(true).type2Reference(true)
                .excludedMedicalTags(Set.of()).build();
        var candidates = new ArrayList<>(service.getCandidateDishesForSolver(filter));
        filter.setTeamRecipe(true);
        candidates.addAll(service.getCandidateDishesForSolver(filter));
        assertFalse(expected.isEmpty());
        assertEquals(expected, candidates.stream().map(DishSolverDto::getDishId).collect(Collectors.toSet()));
        for (var dish : candidates) {
            assertEquals(dish.getRole() == DishRole.SNACK, dish.getValidMealSlots().contains(MealSlot.SNACK));
            assertTrue(dish.getReferenceGi().compareTo(BigDecimal.valueOf(50)) <= 0);
            assertNotNull(dish.getReferenceGlX100());
            assertNotNull(dish.getSourceCarbsX100());
            assertTrue(dish.getEnergyX100() > 0);
            assertNotNull(dish.getSodiumX100());
            assertNotNull(dish.getCholesterolX100());
            assertFalse(dish.isFiberUnavailable());
        }
        assertEquals(Map.of(DishRole.COMPOSITE_DISH, 6L, DishRole.MAIN_STARCH, 7L,
                DishRole.PROTEIN_DISH, 8L, DishRole.VEGGIE_DISH, 6L, DishRole.SNACK, 14L),
                candidates.stream().collect(Collectors.groupingBy(DishSolverDto::getRole, Collectors.counting())));
        assertEquals(16, candidates.stream().filter(d -> d.getCode().startsWith("NHOM_ASIA_")).count());
        var beans = candidates.stream().filter(d -> "NIN_BULK_VPF_000070".equals(d.getCode())).findFirst().orElseThrow();
        assertEquals(664L, beans.getSourceCarbsX100());
        assertEquals(664L, json.valueToTree(beans).path("sourceCarbsX100").asLong());
        assertEquals(145L, beans.getReferenceGlX100());
        for (var dish : team) {
            if (!dish.getCode().startsWith("NHOM_ASIA_")) continue;
            assertTrue(approved.contains(dish.getCode()));
            var quality = json.readTree(dish.getNutritionQualityJson());
            assertFalse(quality.path("portionReviewSources").isEmpty());
            var reference = quality.path("glycemicEvidence").path("reference");
            assertTrue(reference.path("source").asText().startsWith("https://"));
            assertFalse(reference.path("locator").asText().isBlank());
            assertFalse(reference.path("limitation").asText().isBlank());
            if (dish.getDishRole() == DishRole.COMPOSITE_DISH)
                assertEquals(Set.of(MealSlot.BREAKFAST), dish.getMealSlots());
        }
        filter.setExcludedMedicalTags(Set.of(MedicalTag.ALLERGEN_PEANUT, MedicalTag.ALLERGEN_SOY));
        var restricted = service.getCandidateDishesForSolver(filter);
        assertTrue(restricted.stream().noneMatch(d -> Set.of("NHOM_ASIA_SOY", "NHOM_ASIA_PEANUT",
                "NHOM_ASIA_CHICKEN_RICE", "NHOM_ASIA_ROTI_SOY").contains(d.getCode())));
        assertTrue(restricted.stream().filter(d -> d.getRole() == DishRole.PROTEIN_DISH).count() >= 6);
        assertTrue(restricted.stream().filter(d -> d.getRole() == DishRole.COMPOSITE_DISH).count() >= 3);
        var first = team.stream().filter(d -> expected.contains(d.getId())).findFirst().orElseThrow();
        first.getMedicalTags().add(MedicalTag.ALLERGEN_FISH);
        filter.setExcludedMedicalTags(Set.of(MedicalTag.ALLERGEN_FISH));
        assertTrue(service.getCandidateDishesForSolver(filter).stream().noneMatch(d -> d.getDishId().equals(first.getId())));
        filter.setExcludedMedicalTags(Set.of());
        filter.setUserId(7L);
        when(preferences.findByUserId(7L)).thenReturn(List.of(UserFoodPreference.builder()
                .dish(first).preferenceType(PreferenceType.DISLIKE).build()));
        var disliked = service.getCandidateDishesForSolver(filter).stream()
                .filter(d -> d.getDishId().equals(first.getId())).findFirst().orElseThrow();
        assertEquals(PreferenceType.DISLIKE, disliked.getPreference());
        assertEquals(first.getPopularityScore(), disliked.getBasePreferenceScore());
    }
}
