package com.example.foodcatalogservice.entity.enums;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum MealSlot {
    BREAKFAST, LUNCH, SNACK, DINNER;

    // Older clients can submit either snack time. Responses always use SNACK.
    @JsonCreator
    public static MealSlot fromValue(String value) {
        return switch (value) {
            case "MORNING_SNACK", "AFTERNOON_SNACK" -> SNACK;
            default -> valueOf(value);
        };
    }
}
