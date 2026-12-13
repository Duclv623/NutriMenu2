package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.service.CatalogGlycemia.*;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class CatalogGlycemiaTest {
    private ComponentGi ingredient(int grams, Integer gi) {
        return new ComponentGi("test", "1 portion", BigDecimal.valueOf(grams),
                gi == null ? null : BigDecimal.valueOf(gi), gi == null ? null : "fixture", "");
    }

    private Review recipe(String status, Integer secondGi) {
        return new Review(status, null, null, null, "test recipe", List.of(new Source("test", "fixture")),
                List.of(ingredient(10, 30), ingredient(30, secondGi), ingredient(0, null)), null, null);
    }

    @Test
    void mixedDishIsCarbohydrateWeightedAndRequiresCompleteReviewedInputs() {
        var review = CatalogGlycemia.validate("mixed", recipe("ESTIMATE", 70), BigDecimal.valueOf(40), true);
        assertEquals(60, review.gi().intValueExact());
        assertEquals(24, review.gl().intValueExact());
        assertThrows(IllegalArgumentException.class, () ->
                CatalogGlycemia.validate("mixed", recipe("ESTIMATE", null), BigDecimal.valueOf(40), true));
        assertThrows(IllegalArgumentException.class, () ->
                CatalogGlycemia.validate("mixed", recipe("ESTIMATE", 70), BigDecimal.valueOf(40), false));
    }

    @Test
    void modelCannotReplaceReferenceOrSurviveStaleInputs() {
        String url = "https://example.org/test";
        var ten = BigDecimal.TEN;
        var gi = BigDecimal.valueOf(40);
        var term = new Term("beans", ten, gi, "test", url);
        var model = new Model("IMPUTED_RECIPE", gi, new BigDecimal("4"), ten, "test", List.of(term));
        var data = new Review("INSUFFICIENT", null, null, ten, "test", List.of(new Source("test", url)),
                List.of(new ComponentGi("beans", "1 portion", ten, null, null, "")), null, model);
        var checked = CatalogGlycemia.validate("recipe", data, ten, true);
        assertNull(checked.gi());
        assertNull(checked.gl());
        assertEquals(gi, checked.displayGi());
        assertTrue(checked.usesModelGi());
        assertThrows(IllegalArgumentException.class, () -> model.validate("recipe", data, ten, false));
        for (var invalid : List.of(
                new Model(model.method(), gi, BigDecimal.ONE, ten, "test", List.of(term)),
                new Model(model.method(), ten, model.gl(), ten, "test", List.of(term)),
                new Model(model.method(), gi, model.gl(), ten, "test", List.of(new Term("rice", ten, gi, "test", url))),
                new Model(model.method(), gi, model.gl(), ten, "test", List.of(new Term("beans", ten, gi, "test", null))))) {
            assertThrows(IllegalArgumentException.class, () -> invalid.validate("recipe", data, ten, true));
        }
        var source = new Model("IMPUTED_SOURCE", gi, model.gl(), ten, "test", List.of(term));
        assertThrows(IllegalArgumentException.class, () -> source.validate("source", recipe("INSUFFICIENT", null),
                BigDecimal.valueOf(11), true));
    }

    @Test
    void partialOrSuggestedRecipesCannotSupplyDishValues() {
        for (boolean quantified : List.of(false, true)) {
            var review = CatalogGlycemia.validate("mixed", recipe("INSUFFICIENT", null), BigDecimal.valueOf(40), quantified);
            assertNull(review.gi());
            assertNull(review.gl());
        }
    }
}
