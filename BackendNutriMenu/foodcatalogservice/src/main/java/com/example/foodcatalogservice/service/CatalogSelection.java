package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.entity.Dish;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.util.Collections;
import java.util.Set;

@Component
public class CatalogSelection {
    private record Approved(Set<String> type2, Set<String> lookup) {}
    private final Approved approved;

    public CatalogSelection(ObjectMapper json) throws IOException {
        try (var input = new ClassPathResource("catalog/approved-dishes.json").getInputStream()) {
            approved = json.readValue(input, Approved.class);
        }
        if (!Collections.disjoint(approved.type2(), approved.lookup())) {
            throw new IllegalArgumentException("Dish codes cannot be both type 2 and lookup-only");
        }
    }

    public boolean isType2(Dish dish) {
        return approved.type2().contains(dish.getCode());
    }

    public String catalogUse(Dish dish) {
        if (isType2(dish)) return "type2";
        if (approved.lookup().contains(dish.getCode())) return "lookup";
        if (dish.getCreatedByUserId() != null && !dish.getCode().startsWith("QA_")) return "personal";
        return "reserve";
    }
}
