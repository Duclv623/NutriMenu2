package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.client.UserIdentityClient.DietaryProfile;
import com.example.foodcatalogservice.entity.enums.MealSlot;
import com.example.foodcatalogservice.exception.BusinessRuleException;
import java.nio.charset.StandardCharsets;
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
    @Autowired JdbcTemplate jdbc;

    private CatalogSearch.Filters options(String keyword, int page) {
        return new CatalogSearch.Filters(keyword, "all", "all", "all", "all", "name", page, 12);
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
