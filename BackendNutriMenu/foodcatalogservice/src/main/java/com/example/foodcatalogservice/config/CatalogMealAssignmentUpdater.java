package com.example.foodcatalogservice.config;

import com.example.foodcatalogservice.dao.repository.DishRepository;
import com.example.foodcatalogservice.entity.enums.MealSlot;
import com.example.foodcatalogservice.service.CatalogMealPolicy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.util.Set;

@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(prefix = "app.catalog", name = "seed-enabled", havingValue = "true", matchIfMissing = true)
public class CatalogMealAssignmentUpdater {
    private final DishRepository dishes;
    private final CatalogMealPolicy meals;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    /** Reconcile existing installations after all catalog startup imports finish. */
    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void updateAssignments() {
        jdbc.execute("SELECT pg_advisory_xact_lock(8132, 4)");
        int updated = 0;
        for (var dish : dishes.findAll()) {
            Set<MealSlot> slots = null;
            if (dish.hasNinReferenceNutrition() || dish.isTeamRecipe()) {
                slots = meals.forCatalog(dish.getNameVi(), dish.getDishRole());
                // Source rows without a planning role must stay unavailable to the solver.
                if (dish.hasNinReferenceNutrition() && dish.getNutritionQualityJson() != null) {
                    var inferred = json.readTree(dish.getNutritionQualityJson()).path("planningRoleInferred");
                    if (inferred.isBoolean() && !inferred.asBoolean()) slots = Set.of();
                }
            } else if (dish.getCode().startsWith("QA_")) {
                slots = meals.validate(dish.getMealSlots());
            }
            if (slots != null && !slots.equals(dish.getMealSlots())) {
                dish.getMealSlots().clear();
                dish.getMealSlots().addAll(slots);
                updated++;
            }
        }
        dishes.flush();
        log.info("Catalog meal assignments: {} existing dishes updated", updated);
    }
}
