package com.example.mealoptimizerservice.entity.enums;

import com.fasterxml.jackson.annotation.JsonAlias;

public enum MealSlot {
    BREAKFAST, LUNCH,
    @JsonAlias({"MORNING_SNACK", "AFTERNOON_SNACK"})
    SNACK,
    DINNER
}
