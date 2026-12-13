package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.client.UserIdentityClient.DietaryProfile;
import com.example.foodcatalogservice.entity.enums.MealSlot;
import com.example.foodcatalogservice.exception.BusinessRuleException;
import java.nio.charset.StandardCharsets;
import com.example.foodcatalogservice.dto.request.CandidateFilterRequest;
import com.example.foodcatalogservice.entity.enums.MedicalTag;
import java.util.stream.Collectors;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;

// Run only against a separate PostgreSQL test database with catalog seed enabled.
@EnabledIfEnvironmentVariable(named = "CATALOG_TEST_DB_URL", matches = "jdbc:postgresql://.+")
@SpringBootTest(properties = {"spring.datasource.url=${CATALOG_TEST_DB_URL}", "app.catalog.seed-enabled=true"})
@Transactional
class CatalogSearchTest {
    @Autowired CatalogSearch search;
    @Autowired CatalogSelection selection;
    @Autowired FoodCatalogService catalog;
    @Autowired CatalogAllergens allergens;
    @Autowired CatalogGlycemia glycemia;
    @Autowired tools.jackson.databind.ObjectMapper json;
    @Autowired JdbcTemplate jdbc;

    private CatalogSearch.Filters options(String keyword, int page) {
        return new CatalogSearch.Filters(keyword, "all", "all", "all", "all", "name", page, 12);
    }

    @Test
    void dishDetailsExposeOneGiAndKeepModelsOutOfPlanning() throws Exception {
        var rows = catalog.getFoodLibrary(800L).stream().filter(d -> "type2".equals(d.getCatalogUse())).toList();
        assertEquals(352, rows.size());
        assertEquals(319, rows.stream().filter(d -> d.getEstimatedGi() != null).map(d -> d.getNameVi()).distinct().count());
        assertEquals(282, rows.stream().filter(d -> d.isGiModeled()).map(d -> d.getNameVi()).distinct().count());
        var tofu = rows.stream().filter(d -> d.getNameVi().startsWith("Đậu phụ")).toList();
        assertEquals(6, tofu.size());
        for (var row : tofu) {
            var detail = catalog.getVisibleDish(800L, row.getId());
            assertTrue(json.valueToTree(detail).path("giModeled").asBoolean(), row.getCode());
            assertEquals(row.getEstimatedGi(), detail.getEstimatedGi());
            assertTrue(detail.getEstimatedGi().signum() > 0);
        }
        var mushroom = tofu.stream().filter(d -> d.getNameVi().equals("Đậu phụ kho nấm")).findFirst().orElseThrow();
        assertEquals(54.295, mushroom.getEstimatedGi().doubleValue());
        for (String filter : Set.of("LOW","MEDIUM","HIGH","NA","NONE")) {
            var page = search.search(800L, new CatalogSearch.Filters("", "all", "all", filter, "all", "name", 0, 100), null);
            assertEquals(rows.stream().filter(d -> filter.equals(d.getGiLevel().name()))
                    .map(d -> d.getNameVi()).distinct().count(), page.total(), filter);
            page.content().forEach(d -> assertEquals(filter, d.getGiLevel().name()));
        }
        var pumpkin = rows.stream().filter(d -> "NHOM_4003_BOILED".equals(d.getCode())).findFirst().orElseThrow();
        assertEquals(66, pumpkin.getEstimatedGi().intValueExact());
        assertFalse(pumpkin.isGiModeled());
        assertFalse(json.valueToTree(pumpkin).has("glycemicReview"));
        assertEquals(pumpkin.getEstimatedGi(), catalog.getDishDetail(pumpkin.getId()).getEstimatedGi());
        var pho = rows.stream().filter(d -> "NIN_BULK_HAN_111022".equals(d.getCode())).findFirst().orElseThrow();
        assertEquals(7.96, pho.getNetCarbG().doubleValue());
        assertEquals(89.06, pho.getEnergyKcal().doubleValue());
        assertEquals(40.268, pho.getEstimatedGi().doubleValue());
        assertTrue(pho.isGiModeled());
        assertNull(pho.getGlycemicLoad());
        assertNull(catalog.calculateDynamicServing(pho.getId(), new java.math.BigDecimal("1.5")).getAdjustedGlycemicLoad());
        var unknown = rows.stream().filter(d -> "NIN_BULK_VPF_000193".equals(d.getCode())).findFirst().orElseThrow();
        assertNull(unknown.getNetCarbG());
        assertNull(unknown.getEstimatedGi());
        assertFalse(unknown.isGiModeled());
        assertNull(catalog.calculateDynamicServing(unknown.getId(), java.math.BigDecimal.TWO).getNetCarbG());
        var request = CandidateFilterRequest.builder().generalReference(true).type2Reference(true)
                .excludedMedicalTags(Set.of()).build();
        var candidates = new java.util.ArrayList<>(catalog.getCandidateDishesForSolver(request));
        request.setTeamRecipe(true);
        candidates.addAll(catalog.getCandidateDishesForSolver(request));
        assertTrue(candidates.stream().noneMatch(d -> "NIN_BULK_VPF_000193".equals(d.getCode())));
        var phoCandidate = candidates.stream().filter(d -> d.getDishId().equals(pho.getId())).findFirst().orElseThrow();
        assertNull(phoCandidate.getReferenceGi());
        assertNull(phoCandidate.getReferenceGlX100());

        var export = System.getenv("TEST_CANDIDATE_DIRECTORY");
        if (export != null) {
            var output = json.createArrayNode();
            for (var row : rows) {
                var review = glycemia.review(dishes.findById(row.getId()).orElseThrow());
                assertNotNull(review, row.getCode());
                tools.jackson.databind.node.ObjectNode data = json.valueToTree(row);
                data.set("glycemicReview", json.valueToTree(review));
                output.add(data);
            }
            java.nio.file.Files.writeString(java.nio.file.Path.of(export, "reviews.json"), json.writeValueAsString(output));
        }
        var changed = dishes.findById(mushroom.getId()).orElseThrow();
        changed.setNetCarbG(java.math.BigDecimal.ONE);
        assertNull(catalog.getDishDetail(changed.getId()).getEstimatedGi());
        var dish = dishes.findByCode("NHOM_4003_BOILED").orElseThrow();
        dish.getIngredients().getFirst().setRawWeightG(java.math.BigDecimal.ONE);
        assertNull(catalog.getDishDetail(dish.getId()).getEstimatedGi());
        var nin = dishes.findByCode("NIN_BULK_VPF_000070").orElseThrow();
        nin.setNetCarbG(new java.math.BigDecimal("33.2"));
        assertNull(catalog.getDishDetail(nin.getId()).getEstimatedGi());
    }

    @Test
    void screeningMatchesSolverAndSearchForTofuAndMixedAllergies() {
        var profile = new DietaryProfile(Set.of("Trứng", "Hải sản"), Set.of());
        assertEquals(117, search.search(800L, options("", 0), profile).total());
        var rows = search.search(800L, options("đậu phụ", 0), profile);
        var tofu = rows.content().stream().map(d -> d.getNameVi()).collect(Collectors.toSet());
        assertEquals(Set.of("Đậu phụ luộc", "Đậu phụ rán", "Đậu phụ nhồi thịt sốt cà chua"), tofu);
        var plain = rows.content().stream().filter(row -> "Đậu phụ luộc".equals(row.getNameVi())).findFirst().orElseThrow();
        var data = json.valueToTree(plain).path("allergenScreening");
        assertEquals("image", data.path("basis").asText());
        assertEquals("ALLERGEN_SOY", data.path("detected").path(0).asText());
        assertTrue(data.path("unresolved").isArray() && data.path("unresolved").isEmpty());
        assertTrue(data.path("unclearIngredients").isArray() && data.path("unclearIngredients").isEmpty());
        assertEquals(0, search.search(800L, options("đậu phụ", 0),
                new DietaryProfile(Set.of("Đậu nành"), Set.of())).total());
        assertEquals(0, search.search(800L, options("", 0),
                new DietaryProfile(Set.of("unknown"), Set.of())).total());
        var request = CandidateFilterRequest.builder().generalReference(true).type2Reference(true)
                .excludedMedicalTags(Set.of(MedicalTag.ALLERGEN_EGG, MedicalTag.ALLERGEN_SEAFOOD)).build();
        var candidates = catalog.getCandidateDishesForSolver(request);
        assertEquals(tofu, candidates.stream().map(d -> d.getNameVi()).filter(n -> n.startsWith("Đậu phụ"))
                .collect(Collectors.toSet()));
        assertTrue(candidates.stream().anyMatch(d -> d.getNameVi().equals("Cháo gà")));
        request.setExcludedMedicalTags(Set.of(MedicalTag.ALLERGEN_SOY));
        assertFalse(catalog.getCandidateDishesForSolver(request).stream().anyMatch(d -> d.getNameVi().startsWith("Đậu phụ")));
        request.setExcludedMedicalTags(Set.of(MedicalTag.HIGH_SODIUM));
        assertTrue(catalog.getCandidateDishesForSolver(request).isEmpty());
    }

    @Test
    void eachProfileLabelFiltersBothCandidateSourcesBeforeNameGrouping() {
        var library = catalog.getFoodLibrary(800L).stream().filter(d -> "type2".equals(d.getCatalogUse())).toList();
        assertEquals(8, CatalogSearch.ALLERGENS.size());
        for (var entry : CatalogSearch.ALLERGENS.entrySet()) {
            var label = entry.getKey();
            var tags = Set.of(MedicalTag.valueOf(entry.getValue()));
            var eligible = library.stream().filter(d -> d.getAllergenScreening().allows(tags)).toList();
            var ids = eligible.stream().map(d -> d.getId()).collect(Collectors.toSet());
            var profile = new DietaryProfile(Set.of(label), Set.of());
            assertEquals(eligible.stream().map(d -> d.getNameVi()).distinct().count(),
                    search.search(800L, options("", 0), profile).total(), label);
            for (boolean team : new boolean[]{true, false}) {
                var request = CandidateFilterRequest.builder().generalReference(true).type2Reference(true)
                        .teamRecipe(team).excludedMedicalTags(tags).build();
                var candidates = catalog.getCandidateDishesForSolver(request);
                assertFalse(candidates.isEmpty(), label);
                for (var candidate : candidates) assertTrue(ids.contains(candidate.getDishId()), label + " " + candidate.getNameVi());
            }
        }
    }

    @Test
    void allApprovedVersionsHaveScreeningAndUncertainIngredientsStayBlocked() {
        var dishes = catalog.getFoodLibrary(800L).stream().filter(d -> "type2".equals(d.getCatalogUse())).toList();
        assertEquals(352, dishes.size());
        assertEquals(326, search.search(800L, options("", 0), null).total());
        assertEquals(117, dishes.stream().filter(d -> "recipe".equals(d.getAllergenScreening().basis())).count());
        assertEquals(198, dishes.stream().filter(d -> "image".equals(d.getAllergenScreening().basis())).count());
        assertEquals(37, dishes.stream().filter(d -> "suggested".equals(d.getAllergenScreening().basis())).count());
        assertEquals(146, dishes.stream().filter(d -> d.getAllergenScreening().unresolved().size() == 8).count());
        for (var dish : dishes) {
            var check = dish.getAllergenScreening();
            for (var tag : CatalogSearch.ALLERGENS.values()) {
                var avoid = MedicalTag.valueOf(tag);
                if (check.detected().contains(avoid) || check.unresolved().contains(avoid) || "suggested".equals(check.basis()))
                    assertFalse(check.allows(Set.of(avoid)), dish.getCode());
            }
        }
    }

    @Test
    void incompleteTeamRecipeCannotPassByLosingAnIngredient() {
        var soup = dishes.findByCode("NHOM_4001_SOUP").orElseThrow();
        var egg = Set.of(MedicalTag.ALLERGEN_EGG);
        assertTrue(allergens.screen(soup).allows(egg));
        assertTrue(soup.getIngredients().size() > 1);
        soup.getIngredients().removeLast();
        assertFalse(allergens.screen(soup).allows(egg));
    }

    @Test
    void missingSourceAndMalformedQualityCannotClearAnAllergy() {
        var tofu = dishes.findByCode("NIN_BULK_VPF_000072").orElseThrow();
        var egg = Set.of(MedicalTag.ALLERGEN_EGG);
        assertTrue(allergens.screen(tofu).allows(egg));
        String original = tofu.getNutritionQualityJson();
        for (var quality : java.util.List.of("{}", "null", "{", "[]",
                "{\"ingredientsComplete\":false,\"blockingOcrUncertainties\":\"unclear\"}",
                "{\"ingredientsComplete\":false,\"nonQuantifiedSourceAnnotations\":[{}]}",
                "{\"ingredientsComplete\":false,\"perAllergenEvidence\":[]}")) {
            tofu.setNutritionQualityJson(quality);
            assertFalse(allergens.screen(tofu).allows(egg), quality);
        }
        tofu.setNutritionQualityJson(null);
        assertFalse(allergens.screen(tofu).allows(egg));
        tofu.setNutritionQualityJson(original);
        tofu.setSourceRecordId("different");
        assertEquals("unavailable", allergens.screen(tofu).basis());
        assertFalse(allergens.screen(tofu).allows(egg));
    }

    @Test
    void oilUncertaintyIsSpecificAndSourceFindingsAccumulate() {
        var fried = dishes.findByCode("NIN_BULK_VPF_000124").orElseThrow();
        var screening = allergens.screen(fried);
        assertTrue(screening.allows(Set.of(MedicalTag.ALLERGEN_EGG)));
        assertFalse(screening.allows(Set.of(MedicalTag.ALLERGEN_PEANUT)));
        assertTrue(screening.unclearIngredients().contains("Dầu thực vật"));
        fried.setNutritionQualityJson("""
                {"ingredientsComplete":false,"perAllergenEvidence":{
                   "ALLERGEN_SOY":{"status":"ABSENT_CONFIRMED"},
                   "ALLERGEN_EGG":{"status":"PRESENT"},
                   "ALLERGEN_DAIRY":{"status":"UNKNOWN"}}}
                """);
        var updated = allergens.screen(fried);
        assertTrue(updated.detected().containsAll(Set.of(MedicalTag.ALLERGEN_EGG, MedicalTag.ALLERGEN_SOY)));
        assertFalse(updated.allows(Set.of(MedicalTag.ALLERGEN_DAIRY)));
        assertTrue(updated.allows(Set.of(MedicalTag.ALLERGEN_FISH)));
    }

    @Test
    void accentedSearchAndDisjointPages() {
        var first = search.search(800L, options("", 0), null);
        var second = search.search(800L, options("", 1), null);
        assertEquals(12, first.content().size());
        assertEquals(first.total(), second.total());
        assertTrue(first.content().stream().noneMatch(a ->
                second.content().stream().anyMatch(b -> a.getNameVi().equalsIgnoreCase(b.getNameVi()))));
        var pho = search.search(800L, options("phở", 0), null);
        assertTrue(pho.total() > 0);
        assertEquals(pho.total(), search.search(800L, options(" PHO ", 0), null).total());
        assertThrows(BusinessRuleException.class, () -> search.search(800L, options("", -1), null));
    }

    @Test
    void filtersBeforeGroupingAndRespectsPreferences() {
        var selected = search.search(800L, options("", 0), null).content().getFirst();
        jdbc.update("INSERT INTO user_food_preferences(user_id,dish_id,preference_type) VALUES (?,?,?)",
                800L, selected.getId(), "FAVORITE");
        var favorites = new CatalogSearch.Filters("", "all", "all", "all", "favorite", "name", 0, 12);
        assertEquals(1, search.search(800L, favorites, null).total());
        assertEquals(0, search.search(801L, favorites, null).total());
        var excluded = new DietaryProfile(Set.of("Cá"), Set.of(selected.getNameVi(), "thịt bò"));
        assertEquals(0, search.search(800L, favorites, excluded).total());
        var snack = new CatalogSearch.Filters("", "SNACK", "snack", "all", "all", "energyKcal", 0, 12);
        var rows = search.search(800L, snack, null).content();
        assertFalse(rows.isEmpty());
        for (int i = 1; i < rows.size(); i++)
            assertTrue(rows.get(i-1).getEnergyKcal().compareTo(rows.get(i).getEnergyKcal()) <= 0);
    }

    @Test
    void migratedPersonalSnackAppearsOnceAndOnlyForItsOwner() throws Exception {
        var id = jdbc.queryForObject("""
                SELECT id FROM dishes WHERE is_active AND created_by_user_id IS NULL
                AND dish_role='SNACK' AND catalog_use IN ('lookup','type2') ORDER BY id LIMIT 1
                """, Long.class);
        jdbc.update("UPDATE dishes SET created_by_user_id=800, catalog_use='personal' WHERE id=?", id);
        // Shadow the seeded table with its old schema for this transaction only.
        jdbc.execute("""
                CREATE TEMP TABLE dish_meal_slots (
                    dish_id bigint, meal_slot varchar(30) CHECK (meal_slot IN
                    ('BREAKFAST','LUNCH','DINNER','MORNING_SNACK','AFTERNOON_SNACK')),
                    PRIMARY KEY (dish_id, meal_slot)
                ) ON COMMIT DROP
                """);
        jdbc.update("INSERT INTO dish_meal_slots VALUES (?, 'MORNING_SNACK'), (?, 'AFTERNOON_SNACK')", id, id);
        var migration = new ClassPathResource("db/merge-snack.sql").getContentAsString(StandardCharsets.UTF_8);
        jdbc.execute(migration);
        jdbc.execute(migration);
        var snack = new CatalogSearch.Filters("", "all", "snack", "all", "personal", "name", 0, 12);
        var results = search.search(800L, snack, null);
        assertEquals(1, results.total());
        assertEquals(id, results.content().getFirst().getId());
        assertEquals(Set.of(MealSlot.SNACK), results.content().getFirst().getMealSlots());
        assertEquals(0, search.search(801L, snack, null).total());
    }

    @Test
    void importNeverOverridesAdminAndPrivateDishesRemainPrivate() {
        var row = search.admin("QA_PR_HEO_AP_CHAO", "reserve", 0, 5).content().getFirst();
        assertThrows(BusinessRuleException.class, () -> search.classify(row.id(), "type2"));
        assertEquals("lookup", search.classify(row.id(), "lookup").catalogUse());
        // Flush the pending JPA change before simulating another startup.
        dishes.flush();
        selection.initializeUnclassified();
        assertEquals(1, search.admin(row.code(), "lookup", 0, 5).total());
        jdbc.update("UPDATE dishes SET created_by_user_id=800, catalog_use='personal', name_normalized='monriengtest' WHERE id=?", row.id());
        assertEquals(1, search.search(800, options("monriengtest", 0), null).total());
        assertEquals(0, search.search(801, options("monriengtest", 0), null).total());
        var personal = new CatalogSearch.Filters("", "all", "all", "all", "personal", "name", 0, 12);
        assertEquals(1, search.search(800, personal, null).total());
        assertEquals(0, search.search(801, personal, null).total());
        assertEquals(0, search.admin(row.code(), "all", 0, 5).total());
    }

    @Autowired com.example.foodcatalogservice.dao.repository.DishRepository dishes;
    @Autowired com.example.foodcatalogservice.config.NinCatalogSeeder nin;
    @Autowired com.example.foodcatalogservice.config.TeamRecipeSeeder recipes;
    @Autowired jakarta.persistence.EntityManager em;

    @Test
    void reimportKeepsManualEditsAndScalesTheOriginalPortionOnlyOnce() throws Exception {
        String bean = "NIN_BULK_VPF_000070";
        String carrot = "NHOM_4007_BOILED";
        String sprouts = "NHOM_4036_BOILED";
        jdbc.update("""
                UPDATE dishes SET household_unit_label='phần theo nguồn', calories_kcal=243,
                protein_g=24, fat_g=1.6, net_carb_g=33.2, total_carb_g=33.2, fiber_g=8, sodium_mg=20,
                nutrition_quality_json='{"missingFields":["cholesterolMg"],"planningRoleInferred":true}'
                WHERE code=?
                """, bean);
        jdbc.update("""
                UPDATE dishes SET cholesterol_mg=NULL, estimated_gi=NULL, glycemic_load=NULL,
                nutrition_quality_json='{"source":"NHOM_RECIPE","glycemicEvidence":{"status":"GI_UNKNOWN"}}'
                WHERE code IN (?,?)
                """, carrot, sprouts);
        jdbc.update("UPDATE dish_ingredients SET raw_weight_g=77 WHERE dish_id=(SELECT id FROM dishes WHERE code=?)", carrot);
        for (int i = 0; i < 2; i++) {
            em.clear();
            nin.run();
            recipes.run();
            em.flush();
            em.clear();
            var portion = dishes.findByCode(bean).orElseThrow();
            assertEquals(664, portion.getNetCarbG().movePointRight(2).intValueExact());
            assertEquals(486L, portion.getCaloriesScaledX10());
            assertFalse(portion.getNutritionQualityJson().contains("\"cholesterolMg\""));
            assertNull(dishes.findByCode(carrot).orElseThrow().getCholesterolMg());
            assertNull(dishes.findByCode(carrot).orElseThrow().getEstimatedGi());
            assertEquals(25, dishes.findByCode(sprouts).orElseThrow().getEstimatedGi().intValueExact());
        }
    }
}
