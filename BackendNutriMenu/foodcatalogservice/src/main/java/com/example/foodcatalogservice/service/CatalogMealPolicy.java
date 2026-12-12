package com.example.foodcatalogservice.service;

import com.example.foodcatalogservice.entity.enums.DishRole;
import com.example.foodcatalogservice.entity.enums.MealSlot;
import com.example.foodcatalogservice.exception.BusinessRuleException;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.text.Normalizer;
import java.util.EnumSet;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class CatalogMealPolicy {
    private record Assignments(String description, Set<String> breakfastDishNames) {}
    private final Set<String> breakfastNames;

    public CatalogMealPolicy(ObjectMapper json) throws IOException {
        try (var input = new ClassPathResource("catalog/meal-assignments.json").getInputStream()) {
            breakfastNames = json.readValue(input, Assignments.class).breakfastDishNames().stream()
                    .map(CatalogMealPolicy::nameKey).collect(Collectors.toUnmodifiableSet());
        }
    }

    public Set<MealSlot> forCatalog(String name, DishRole role) {
        if (role == null) return EnumSet.noneOf(MealSlot.class);
        if (role == DishRole.SNACK) return EnumSet.of(MealSlot.AFTERNOON_SNACK);
        return breakfastNames.contains(nameKey(name)) ? EnumSet.of(MealSlot.BREAKFAST)
                : EnumSet.of(MealSlot.LUNCH, MealSlot.DINNER);
    }

    public Set<MealSlot> validate(Set<MealSlot> requested) {
        if (requested == null || requested.isEmpty())
            throw invalid("Hãy chọn bữa sáng, bữa phụ hoặc bữa trưa/tối.");
        Set<MealSlot> slots = EnumSet.copyOf(requested);
        // Keep the existing wire enum compatible while using one snack slot.
        if (slots.remove(MealSlot.MORNING_SNACK)) slots.add(MealSlot.AFTERNOON_SNACK);
        if (slots.size() > 1 && (slots.contains(MealSlot.BREAKFAST) || slots.contains(MealSlot.AFTERNOON_SNACK)))
            throw invalid("Món bữa sáng hoặc bữa phụ chỉ được chọn một bữa. Chỉ bữa trưa và bữa tối được đi cùng nhau.");
        return slots;
    }

    private static BusinessRuleException invalid(String message) {
        return new BusinessRuleException(HttpStatus.BAD_REQUEST, message);
    }

    private static String nameKey(String name) {
        return Normalizer.normalize(name, Normalizer.Form.NFC).trim().replaceAll("\\s+", " ")
                .toLowerCase(java.util.Locale.ROOT);
    }
}
