package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.client.UserIdentityClient.DietaryProfile;
import com.example.foodcatalogservice.entity.enums.MealSlot;
import com.example.foodcatalogservice.entity.enums.PreferenceType;
import com.example.foodcatalogservice.exception.BusinessRuleException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import com.example.foodcatalogservice.dto.request.CandidateFilterRequest;
import com.example.foodcatalogservice.dto.request.SolverCoverageDiagnosticRequest;
import com.example.foodcatalogservice.entity.enums.GiLevel;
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
    void planningAndLibraryExcludeBeefCutsButKeepMilk() {
        for (String term : Set.of("Thịt bò", "thit bo")) {
            var profile = new DietaryProfile(Set.of(), Set.of(term));
            var blocked = search.planningExclusions(profile.excludedFoods());
            assertTrue(blocked.unmatched().isEmpty());
            for (String name : Set.of("Bắp bò luộc", "Bò kho tiêu", "Bún bò Huế", "Phở bò thăn và nạm")) {
                var rows = search.search(800L, options(name, 0), null).content();
                assertFalse(rows.isEmpty(), name);
                assertTrue(rows.stream().allMatch(row -> blocked.dishIds().contains(row.getId())), name);
                assertEquals(0, search.search(800L, options(name, 0), profile).total(), name);
            }
            for (String name : Set.of("Sữa bò tươi", "Vịt xào gừng", "Cháo chim bồ câu")) {
                var rows = search.search(800L, options(name, 0), profile).content();
                assertFalse(rows.isEmpty(), name);
                assertFalse(blocked.dishIds().contains(rows.getFirst().getId()), name);
            }
        }
        assertEquals(Set.of("xyz"), search.planningExclusions(Set.of("thịt bò", "xyz")).unmatched());
    }

    @Test
    void fishExclusionMatchesWholeVietnameseWordsBeforePaging() {
        var profile = new DietaryProfile(Set.of(), Set.of("cá"));
        var blocked = search.planningExclusions(profile.excludedFoods());
        for (String name : Set.of("Đậu phụ rán", "Canh bí đao thịt nạc băm", "Hạt mắc ca")) {
            var rows = search.search(800L, options(name, 0), profile).content();
            assertFalse(rows.isEmpty(), name);
            assertFalse(blocked.dishIds().contains(rows.getFirst().getId()), name);
        }
        var fish = options("Cá hồi hấp gừng", 0);
        assertTrue(blocked.dishIds().contains(search.search(800L, fish, null).content().getFirst().getId()));
        assertEquals(0, search.search(800L, fish, profile).total());
    }

    @Test
    void energyOrderAppliesAcrossPagesInBothDirections() {
        for (String sort : Set.of("energyKcal", "energyKcalDesc")) {
            BigDecimal previous = null;
            for (int page = 0; page < 2; page++) {
                var filters = new CatalogSearch.Filters("", "all", "all", "all", "all", sort, page, 12);
                var results = search.search(800L, filters, null).content();
                assertEquals(12, results.size());
                for (var row : results) {
                    var energy = row.getEnergyKcal();
                    if (previous != null) assertTrue(sort.equals("energyKcal")
                            ? energy.compareTo(previous) >= 0 : energy.compareTo(previous) <= 0);
                    previous = energy;
                }
            }
        }
    }

    // These checks use the original 352 reviewed variants. Keep the workbook seed
    // and the later Asian recipes out of their counts within the test transaction.
    private void useLegacyCatalog() throws Exception {
        jdbc.update("UPDATE dishes SET catalog_use='reserve' WHERE catalog_use='estimate'");
        // Shared ingredient codes have different nutrients in the two datasets.
        jdbc.update("UPDATE ingredients SET vfc_code='WORKBOOK_' || vfc_code WHERE starts_with(vfc_code, 'NHOM_')");
        new com.example.foodcatalogservice.config.NinCatalogSeeder(dishes, jdbc, json, meals).run();
        new com.example.foodcatalogservice.config.TeamRecipeSeeder(jdbc, json, ingredients, dishes, meals).run();
        em.flush();
        em.clear();
        try (var input = new ClassPathResource("legacy/approved-dishes.json").getInputStream()) {
            var approved = json.readTree(input).path("type2");
            var codes = new java.util.ArrayList<Object[]>();
            for (var code : approved) {
                if (!code.asText().startsWith("NHOM_ASIA_")) codes.add(new Object[]{code.asText()});
            }
            jdbc.batchUpdate("UPDATE dishes SET catalog_use='type2' WHERE code=?", codes);
        }
    }

    @Test
    void dishDetailsExposeOneGiAndKeepModelsOutOfPlanning() throws Exception {
        useLegacyCatalog();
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
        // The V1 solver excludes dishes without a published planning GI and GL.
        assertFalse(pho.isType2PlanEligible());
        assertTrue(candidates.stream().noneMatch(d -> d.getDishId().equals(pho.getId())));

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
    void screeningMatchesSolverAndSearchForTofuAndMixedAllergies() throws Exception {
        useLegacyCatalog();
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
        var expected = catalog.getFoodLibrary(800L).stream()
                .filter(d -> "NIN_SOURCE_PORTION".equals(d.getNutritionBasis()) && d.isType2PlanEligible())
                .filter(d -> d.getAllergenScreening().allows(request.getExcludedMedicalTags()))
                .map(d -> d.getId()).collect(Collectors.toSet());
        assertFalse(expected.isEmpty());
        assertEquals(expected, candidates.stream().map(d -> d.getDishId()).collect(Collectors.toSet()));
        request.setExcludedMedicalTags(Set.of(MedicalTag.ALLERGEN_SOY));
        assertFalse(catalog.getCandidateDishesForSolver(request).stream().anyMatch(d -> d.getNameVi().startsWith("Đậu phụ")));
        request.setExcludedMedicalTags(Set.of(MedicalTag.HIGH_SODIUM));
        assertTrue(catalog.getCandidateDishesForSolver(request).isEmpty());
    }

    @Test
    void eachProfileLabelFiltersBothCandidateSourcesBeforeNameGrouping() throws Exception {
        useLegacyCatalog();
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
    void allApprovedVersionsHaveScreeningAndUncertainIngredientsStayBlocked() throws Exception {
        useLegacyCatalog();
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
    void incompleteTeamRecipeCannotPassByLosingAnIngredient() throws Exception {
        useLegacyCatalog();
        var soup = dishes.findByCode("NHOM_4001_SOUP").orElseThrow();
        var egg = Set.of(MedicalTag.ALLERGEN_EGG);
        assertTrue(allergens.screen(soup).allows(egg));
        assertTrue(soup.getIngredients().size() > 1);
        soup.getIngredients().removeLast();
        assertFalse(allergens.screen(soup).allows(egg));
    }

    @Test
    void missingSourceAndMalformedQualityCannotClearAnAllergy() throws Exception {
        useLegacyCatalog();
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
    void oilUncertaintyIsSpecificAndSourceFindingsAccumulate() throws Exception {
        useLegacyCatalog();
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
        for (String meal : Set.of("SNACK", "MORNING_SNACK", "AFTERNOON_SNACK")) {
            var legacy = new CatalogSearch.Filters("", "SNACK", meal, "all", "all", "energyKcal", 0, 12);
            assertEquals(rows.stream().map(d -> d.getId()).toList(),
                    search.search(800L, legacy, null).content().stream().map(d -> d.getId()).toList());
        }
        for (int i = 1; i < rows.size(); i++)
            assertTrue(rows.get(i-1).getEnergyKcal().compareTo(rows.get(i).getEnergyKcal()) <= 0);
    }

    @Test
    void oldMarksOnPersonalRecipesNeverAppearInPreferenceTabs() {
        var id = search.search(800L, options("", 0), null).content().getFirst().getId();
        jdbc.update("UPDATE dishes SET created_by_user_id=800, catalog_use='personal' WHERE id=?", id);
        jdbc.update("INSERT INTO user_food_preferences(user_id,dish_id,preference_type) VALUES (?,?,?)",
                800L, id, "FAVORITE");
        for (String preference : Set.of("favorite", "dislike")) {
            jdbc.update("UPDATE user_food_preferences SET preference_type=? WHERE user_id=800 AND dish_id=?",
                    preference.toUpperCase(java.util.Locale.ROOT), id);
            var filters = new CatalogSearch.Filters("", "all", "all", "all", preference, "name", 0, 12);
            assertEquals(0, search.search(800L, filters, null).total());
        }
        var personal = new CatalogSearch.Filters("", "all", "all", "all", "personal", "name", 0, 12);
        assertEquals(1, search.search(800L, personal, null).total());
    }

    @Test
    void retireNutrientsKeepsOtherValuesAndTagsOnRepeatUpgrade() throws Exception {
        for (var table : java.util.List.of("ingredients", "dishes")) {
            jdbc.execute("CREATE TEMP TABLE " + table + " (id bigint, fat_g numeric, cholesterol_mg numeric, "
                    + "saturated_fat_g numeric, potassium_mg numeric, purine_mg numeric) ON COMMIT DROP");
            jdbc.update("INSERT INTO " + table + " VALUES (1, 9, 180, 2, 125, 15)");
        }
        jdbc.execute("""
                CREATE TEMP TABLE dish_medical_tags (dish_id bigint, medical_tag varchar(30)
                    CHECK (medical_tag IN ('HIGH_SATURATED_FAT','HIGH_SODIUM','HIGH_PURINE'))) ON COMMIT DROP
                """);
        jdbc.execute("CREATE TEMP TABLE ingredient_allergens (ingredient_id bigint, allergen_tag varchar(30)) ON COMMIT DROP");
        jdbc.update("INSERT INTO dish_medical_tags VALUES (1,'HIGH_SATURATED_FAT'), (1,'HIGH_SODIUM'), (1,'HIGH_PURINE')");
        jdbc.update("INSERT INTO ingredient_allergens VALUES (1,'HIGH_POTASSIUM'), (1,'ALLERGEN_FISH')");

        var migration = new ClassPathResource("db/retire-nutrients.sql").getContentAsString(StandardCharsets.UTF_8);
        jdbc.execute(migration);
        jdbc.execute(migration);
        for (var table : java.util.List.of("ingredients", "dishes")) {
            var row = jdbc.queryForMap("SELECT * FROM " + table);
            assertEquals(Set.of("id", "fat_g", "cholesterol_mg"), row.keySet());
            assertEquals(9, ((Number) row.get("fat_g")).intValue());
            assertEquals(180, ((Number) row.get("cholesterol_mg")).intValue());
        }
        assertEquals("HIGH_SODIUM", jdbc.queryForObject("SELECT medical_tag FROM dish_medical_tags", String.class));
        assertEquals("ALLERGEN_FISH", jdbc.queryForObject("SELECT allergen_tag FROM ingredient_allergens", String.class));
    }

    @Test
    void migratedPersonalSnackAppearsOnceAndOnlyForItsOwner() throws Exception {
        var id = jdbc.queryForObject("""
                SELECT id FROM dishes WHERE is_active AND created_by_user_id IS NULL
                AND dish_role='SNACK' AND catalog_use IN ('lookup','type2','estimate') ORDER BY id LIMIT 1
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
        var row = search.admin("NM_PR_001", "estimate", 0, 5).content().getFirst();
        assertThrows(BusinessRuleException.class, () -> search.classify(row.id(), "type2"));
        assertEquals("reserve", search.classify(row.id(), "reserve").catalogUse());
        // Flush the pending JPA change before simulating another startup.
        dishes.flush();
        selection.initializeUnclassified();
        assertEquals(1, search.admin(row.code(), "reserve", 0, 5).total());
        jdbc.update("UPDATE dishes SET created_by_user_id=800, catalog_use='personal', name_normalized='monriengtest' WHERE id=?", row.id());
        assertEquals(1, search.search(800, options("monriengtest", 0), null).total());
        assertEquals(0, search.search(801, options("monriengtest", 0), null).total());
        var personal = new CatalogSearch.Filters("", "all", "all", "all", "personal", "name", 0, 12);
        assertEquals(1, search.search(800, personal, null).total());
        assertEquals(0, search.search(801, personal, null).total());
        assertEquals(0, search.admin(row.code(), "all", 0, 5).total());
    }

    @Autowired com.example.foodcatalogservice.dao.repository.DishRepository dishes;
    @Autowired com.example.foodcatalogservice.dao.repository.IngredientRepository ingredients;
    @Autowired CatalogMealPolicy meals;
    @Autowired com.example.foodcatalogservice.config.CatalogDataSeederConfig seeder;
    @Autowired jakarta.persistence.EntityManager em;

    @Test
    void copiesWorkbookDishAsLookupWithoutChangingItsSourceOrPlanningEligibility() {
        var row = search.admin("NM_CO_002", "all", 0, 1).content().getFirst();
        assertTrue(row.recipeLocked());
        var original = catalog.getDishDetail(row.id());
        var request = com.example.foodcatalogservice.dto.request.CreateDishRequest.builder()
                .code("COPY_PHO").nameVi("Phở gà (bản sao)").cookingMethod(original.getCookingMethod())
                .dishRole(original.getRole()).householdUnitLabel(original.getHouseholdUnitLabel())
                .mealSlots(Set.of(MealSlot.BREAKFAST)).preparationSteps(original.getPreparationSteps())
                .recipeItems(original.getRecipeBreakdown().stream().map(item ->
                        com.example.foodcatalogservice.dto.request.RecipeItemRequest.builder()
                                .ingredientId(item.getIngredientId()).rawWeightG(item.getRawWeightG())
                                .isMainIngredient(item.isMainIngredient()).build()).toList()).build();
        var copy = catalog.createDish(request, null);
        em.flush();
        em.clear();
        assertNotEquals(row.id(), copy.getId());
        assertFalse(search.admin("COPY_PHO", "lookup", 0, 1).content().getFirst().recipeLocked());
        assertEquals(original.getPreparationSteps(), catalog.getDishDetail(copy.getId()).getPreparationSteps());
        assertFalse(copy.isSolverEligible());
        assertNull(copy.getNutritionBasis());
        assertFalse(catalog.getCandidateDishesForSolver(CandidateFilterRequest.builder()
                .maxGiAllowed(java.math.BigDecimal.valueOf(100)).maxCandidatesPerRole(1000).build()).stream()
                .anyMatch(candidate -> copy.getId().equals(candidate.getDishId())));
        assertEquals(original, catalog.getDishDetail(row.id()));
    }

    @Test
    void workbookPhotosBackfillOnlyMissingLinksOnRestart() throws Exception {
        jdbc.update("UPDATE dishes SET image_url=NULL WHERE code='NM_ST_001'");
        jdbc.update("UPDATE dishes SET image_url='https://example.org/custom.jpg' WHERE code='NM_ST_002'");
        em.clear();
        seeder.seedWorkbookCatalog().run();
        em.flush();
        em.clear();
        var rice = catalog.libraryDetail(dishes.findByCode("NM_ST_001").orElseThrow());
        assertEquals("/api/food-images/NM_ST_001.webp", rice.getImageUrl());
        assertNotNull(rice.getImageSourceUrl());
        assertNotNull(rice.getImageCredit());
        var custom = catalog.libraryDetail(dishes.findByCode("NM_ST_002").orElseThrow());
        assertEquals("https://example.org/custom.jpg", custom.getImageUrl());
        assertNull(custom.getImageSourceUrl());
        assertEquals(690, jdbc.queryForObject("SELECT count(*) FROM dishes WHERE image_url IS NOT NULL", Integer.class));
    }

    @Test
    void workbookImportKeepsQuantitiesStepsAndMealSlotsAcrossRestarts() throws Exception {
        seeder.seedWorkbookCatalog().run();
        em.flush();
        em.clear();
        assertEquals(554, ingredients.count());
        assertEquals(690, dishes.count());
        assertEquals(690, search.admin("", "estimate", 0, 1).total());
        assertEquals(0, search.admin("", "lookup", 0, 1).total());
        assertEquals(3122, jdbc.queryForObject("SELECT count(*) FROM dish_ingredients", Integer.class));
        assertEquals(1781, jdbc.queryForObject("SELECT count(*) FROM dish_preparation_steps", Integer.class));
        assertEquals(1357, jdbc.queryForObject("SELECT count(*) FROM dish_meal_slots", Integer.class));
        assertEquals(1297, jdbc.queryForObject("SELECT count(*) FROM dish_medical_tags", Integer.class));
        assertEquals("Trứng gà", ingredients.findByVfcCode("NHOM_FCT2007_9001").orElseThrow().getNameVi());
        assertEquals("Trứng gà ta", ingredients.findByVfcCode("NHOM_NIN_9001").orElseThrow().getNameVi());
        assertEquals(554, ingredients.searchRecipeIngredients("", org.springframework.data.domain.Pageable.unpaged()).size());
        var pho = catalog.libraryDetail(dishes.findByCode("NM_CO_002").orElseThrow());
        assertEquals(Set.of(MealSlot.BREAKFAST, MealSlot.LUNCH, MealSlot.DINNER), pho.getMealSlots());
        assertEquals("catalog_recipe", pho.getPreparationGuideKind());
        assertFalse(pho.getPreparationSteps().isEmpty());
        assertTrue(pho.isType2PlanEligible());
        assertEquals("estimate", pho.getCatalogUse());
        assertFalse(json.readTree(pho.getNutritionQualityJson()).path("type2ReferenceEligible").asBoolean());
        assertEquals(42137, pho.getEnergyKcal().movePointRight(2).intValueExact());
        var rice = dishes.findByCode("NM_ST_001").orElseThrow().getIngredients().getFirst();
        assertEquals("NHOM_NIN_1004", rice.getIngredient().getVfcCode());
        assertEquals("Gạo tẻ trắng (65 g đề xuất)", rice.getSourceAmountText());
        assertEquals(65, rice.getRawWeightG().intValueExact());
        var chicken = dishes.findByCode("NM_PR_001").orElseThrow();
        assertEquals(431, chicken.getEstimatedGi().movePointRight(1).intValueExact());
        assertEquals(4L, catalog.getSingleSolverDto(chicken.getId(), null, false).getGlX10());
        assertNull(catalog.calculateDynamicServing(chicken.getId(), java.math.BigDecimal.ONE).getAdjustedBadge());
    }

    @Test
    void dislikesStayEligibleButExplicitExclusionsWin() {
        long user = 90123L;
        var request = CandidateFilterRequest.builder().userId(user).generalReference(true)
                .type2Reference(true).teamRecipe(true).excludedMedicalTags(Set.of()).build();
        var dish = dishes.findByCode("NM_CO_002").orElseThrow();
        for (var preference : java.util.List.of(PreferenceType.FAVORITE, PreferenceType.DISLIKE)) {
            catalog.setUserDishPreference(user, dish.getId(), preference);
            var option = catalog.getCandidateDishesForSolver(request).stream()
                    .filter(d -> d.getDishId().equals(dish.getId())).findFirst().orElseThrow();
            assertEquals(preference, option.getPreference());
            assertEquals(dish.getPopularityScore(), option.getBasePreferenceScore());
        }
        request.setExcludedRecentDishIds(Set.of(dish.getId()));
        assertFalse(catalog.getCandidateDishesForSolver(request).stream().anyMatch(d -> d.getDishId().equals(dish.getId())));
    }

    @Test
    @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named = "energy.benchmark", matches = "true")
    void exportBenchmarkCandidates() throws java.io.IOException {
        var candidates = catalog.getCandidateDishesForSolver(CandidateFilterRequest.builder()
                .generalReference(true).type2Reference(true).teamRecipe(true).excludedMedicalTags(Set.of()).build());
        assertEquals(508, candidates.size());
        json.writeValue(new java.io.File("target/energy-candidates.json"), candidates);
        if (Boolean.getBoolean("energy.report")) {
            var profiles = java.util.List.of(Set.<MedicalTag>of(), Set.of(MedicalTag.ALLERGEN_PEANUT),
                    Set.of(MedicalTag.ALLERGEN_FISH, MedicalTag.ALLERGEN_DAIRY, MedicalTag.ALLERGEN_PEANUT));
            for (int i = 0; i < profiles.size(); i++) {
                var filtered = catalog.getCandidateDishesForSolver(CandidateFilterRequest.builder()
                        .generalReference(true).type2Reference(true).teamRecipe(true)
                        .excludedMedicalTags(profiles.get(i)).build());
                System.out.printf("REPORT_PROFILE %d %s%n", i, filtered.stream().map(d -> d.getCode())
                        .sorted().collect(Collectors.joining(",")));
            }
        }
    }

    @Test
    void estimatedRecipesRespectGiAllergiesAndClassification() {
        var request = com.example.foodcatalogservice.dto.request.CandidateFilterRequest.builder()
                .generalReference(true).type2Reference(true).teamRecipe(true).excludedMedicalTags(Set.of()).build();
        var candidates = catalog.getCandidateDishesForSolver(request);
        assertEquals(508, candidates.size());
        assertEquals(508, candidates.stream().map(d -> d.getCode()).distinct().count());
        assertTrue(candidates.stream().anyMatch(d -> d.getReferenceGi().compareTo(BigDecimal.valueOf(55)) == 0));
        assertTrue(candidates.stream().allMatch(d -> d.getCode().startsWith("NM_")
                && d.getReferenceGi().signum() >= 0 && d.getReferenceGi().compareTo(BigDecimal.valueOf(55)) <= 0
                && d.getReferenceGlX100() != null && !d.getRawIngredientsPerServing().isEmpty()));
        var pho = candidates.stream().filter(d -> "NM_CO_002".equals(d.getCode())).findFirst().orElseThrow();
        assertEquals(2015L, pho.getReferenceGlX100());
        assertEquals(5026L, pho.getSourceCarbsX100());
        assertEquals(42137L, pho.getEnergyX100());
        var eggs = Set.of("NM_PR_026", "NM_PR_028", "NM_PR_029");
        assertEquals(eggs, candidates.stream().filter(d -> d.getReferenceGi().signum() == 0)
                .map(d -> d.getCode()).collect(Collectors.toSet()));
        request.setExcludedMedicalTags(Set.of(MedicalTag.ALLERGEN_EGG));
        assertTrue(catalog.getCandidateDishesForSolver(request).stream().noneMatch(d -> eggs.contains(d.getCode())));
        search.classify(pho.getDishId(), "lookup");
        request.setExcludedMedicalTags(Set.of(com.example.foodcatalogservice.entity.enums.MedicalTag.ALLERGEN_FISH));
        var filtered = catalog.getCandidateDishesForSolver(request);
        assertFalse(filtered.isEmpty());
        assertTrue(filtered.size() < candidates.size() - 1);
        assertTrue(filtered.stream().noneMatch(d -> d.getDishId().equals(pho.getDishId())));
        for (var candidate : filtered) {
            var dish = dishes.findById(candidate.getDishId()).orElseThrow();
            assertTrue(java.util.Collections.disjoint(dish.getMedicalTags(), request.getExcludedMedicalTags()));
        }
    }

    @Test
    void workbookZerosAppearInLowGiSearchAndBothCandidatePaths() {
        var expected = Set.of("NM_PR_026", "NM_PR_028", "NM_PR_029");
        var request = CandidateFilterRequest.builder().maxGiAllowed(BigDecimal.ZERO)
                .excludedMedicalTags(Set.of()).build();
        assertEquals(3, catalog.analyzeSolverCoverage(SolverCoverageDiagnosticRequest.builder()
                .maxGiAllowed(BigDecimal.ZERO).build()).getTotalEligibleDishes());
        for (boolean personal : new boolean[]{false, true}) {
            request.setGeneralReference(personal);
            request.setTeamRecipe(personal);
            request.setType2Reference(personal);
            var zero = catalog.getCandidateDishesForSolver(request);
            assertEquals(expected, zero.stream().map(d -> d.getCode()).collect(Collectors.toSet()));
            if (personal) assertTrue(zero.stream().allMatch(d -> d.getReferenceGi().signum() == 0
                    && d.getReferenceGlX100() == 0L));
        }
        for (var code : expected) {
            var egg = dishes.findByCode(code).orElseThrow();
            var results = search.search(800L, new CatalogSearch.Filters(
                    egg.getNameVi(), "all", "all", "LOW", "all", "name", 0, 12), null);
            var detail = results.content().stream().filter(d -> d.getCode().equals(code)).findFirst().orElseThrow();
            assertTrue(detail.isType2PlanEligible());
            assertEquals(GiLevel.LOW, detail.getGiLevel());
            assertEquals(0, detail.getEstimatedGi().signum());
            assertEquals(0, detail.getGlycemicLoad().signum());
        }
    }

    @Test
    void reimportKeepsManualEditsAndScalesTheOriginalPortionOnlyOnce() throws Exception {
        // Load the original recipes only in this rollback-only test. Their ingredient
        // names differ from those in the workbook despite sharing these VFC codes.
        jdbc.update("UPDATE ingredients SET vfc_code='TEST_' || vfc_code WHERE vfc_code IN ('NHOM_NIN_4007','NHOM_NIN_4036')");
        var nin = new com.example.foodcatalogservice.config.NinCatalogSeeder(dishes, jdbc, json, meals);
        var recipes = new com.example.foodcatalogservice.config.TeamRecipeSeeder(jdbc, json, ingredients, dishes, meals);
        nin.run();
        recipes.run();
        em.flush();
        em.clear();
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
            assertEquals(486L, catalog.getSingleSolverDto(portion.getId(), null, false).getCaloriesX10());
            assertFalse(portion.getNutritionQualityJson().contains("\"cholesterolMg\""));
            assertNull(dishes.findByCode(carrot).orElseThrow().getCholesterolMg());
            assertNull(dishes.findByCode(carrot).orElseThrow().getEstimatedGi());
            assertEquals(25, dishes.findByCode(sprouts).orElseThrow().getEstimatedGi().intValueExact());
        }
    }
}
