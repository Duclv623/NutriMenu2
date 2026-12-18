import type { CatalogMeal, MealType } from "../../../types";

export const CATALOG_MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;

// A plan gives each snack a time. All snack times draw from the same catalog pool.
export function catalogMeal(meal: MealType): CatalogMeal {
  return meal === "morning_snack" || meal === "afternoon_snack" || meal === "evening_snack"
    ? "snack" : meal;
}

// The percentages below are used for offline illustrations only. In API mode
// the solver allocates each meal and the stored plan determines what to render.
export const ENERGY_BANDS = [
  {
    min: 1200, max: 1800, template: "STANDARD_4_MEALS",
    macros: "Carbs 50–60% · Đạm 15–20% · Béo 20–30%",
    meals: [
      ["breakfast", 25], ["lunch", 35], ["afternoon_snack", 10], ["dinner", 30],
    ],
  },
  {
    min: 1801, max: 2500, template: "STANDARD_5_MEALS",
    macros: "Carbs 40–50% · Đạm 20–25% · Béo 30–40%",
    meals: [
      ["breakfast", 20], ["morning_snack", 10], ["lunch", 30], ["afternoon_snack", 10], ["dinner", 30],
    ],
  },
  {
    min: 2501, max: 3500, template: "STANDARD_6_MEALS",
    macros: "Carbs 30–40% · Đạm 20–25% · Béo 35–45%",
    meals: [
      ["breakfast", 20], ["morning_snack", 10], ["lunch", 25],
      ["afternoon_snack", 10], ["dinner", 25], ["evening_snack", 10],
    ],
  },
] as const;

export function energyBand(targetKcal: number) {
  return ENERGY_BANDS.find(({ min, max }) => targetKcal >= min && targetKcal <= max);
}
