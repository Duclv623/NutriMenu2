package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.entity.Dish;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Component
@RequiredArgsConstructor
public class CatalogSelection {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private record Approved(Set<String> type2, Set<String> lookup, Set<String> estimate) {}

    // All catalog seeders finish before this event. Never reclassify an existing decision.
    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void initializeUnclassified() {
        if (!Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM dishes WHERE catalog_use IS NULL)", Boolean.class))) return;
        jdbc.execute("SELECT pg_advisory_xact_lock(8132, 4)");
        try (var input = new ClassPathResource("catalog/approved-dishes.json").getInputStream()) {
            var approved = json.readValue(input, Approved.class);
            if (!java.util.Collections.disjoint(approved.type2(), approved.lookup())
                    || !java.util.Collections.disjoint(approved.estimate(), approved.lookup())
                    || !java.util.Collections.disjoint(approved.estimate(), approved.type2()))
                throw new IllegalStateException("Conflicting catalog seed");
            jdbc.batchUpdate("UPDATE dishes SET catalog_use = ? WHERE id = ? AND catalog_use IS NULL",
                    jdbc.query("SELECT id, code, created_by_user_id FROM dishes WHERE catalog_use IS NULL", (rs, i) -> {
                        String code = rs.getString("code");
                        String use = rs.getObject("created_by_user_id") != null
                                ? (code.startsWith("QA_") ? "reserve" : "personal")
                                : approved.estimate().contains(code) ? "estimate"
                                : approved.type2().contains(code) ? "type2"
                                : approved.lookup().contains(code) ? "lookup" : "reserve";
                        return new Object[]{use, rs.getLong("id")};
                    }));
        } catch (java.io.IOException ex) {
            throw new IllegalStateException("Cannot initialize catalog classifications", ex);
        }
    }

    public boolean isType2(Dish dish) {
        return "type2".equals(dish.getCatalogUse()) && dish.getCreatedByUserId() == null;
    }

    public static boolean isEstimate(Dish dish) {
        return "estimate".equals(dish.getCatalogUse()) && dish.isCatalogRecipe() && dish.getCreatedByUserId() == null;
    }

    public String catalogUse(Dish dish) {
        return dish.getCatalogUse() == null ? "reserve" : dish.getCatalogUse();
    }
}
