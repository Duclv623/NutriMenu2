package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.client.UserIdentityClient.DietaryProfile;
import com.example.foodcatalogservice.exception.BusinessRuleException;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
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
}
