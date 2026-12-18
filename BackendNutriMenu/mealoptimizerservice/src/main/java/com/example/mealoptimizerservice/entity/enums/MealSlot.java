package com.example.mealoptimizerservice.entity.enums;

/** Occasions on a saved plan. The food catalog has just one pool for all snacks. */
public enum MealSlot {
    BREAKFAST, MORNING_SNACK, LUNCH, AFTERNOON_SNACK, DINNER, EVENING_SNACK;

    public enum CatalogSlot { BREAKFAST, LUNCH, SNACK, DINNER }

    public CatalogSlot catalogSlot() {
        return switch (this) {
            case BREAKFAST -> CatalogSlot.BREAKFAST;
            case LUNCH -> CatalogSlot.LUNCH;
            case DINNER -> CatalogSlot.DINNER;
            case MORNING_SNACK, AFTERNOON_SNACK, EVENING_SNACK -> CatalogSlot.SNACK;
        };
    }

    public boolean isSnack() {
        return catalogSlot() == CatalogSlot.SNACK;
    }
}
