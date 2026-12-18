import type { Food, MealType, PlanningMode, Profile } from "../../../types";
import { allowedFood } from "../../../utils";
import { isListedFood } from "../../catalog/utils/catalogSelection";
import { CATALOG_MEALS, catalogMeal } from "./energyBands";

export function canIncludePlanDish(food: Food, profile: Profile) {
  return CATALOG_MEALS
    .some(meal => canReplacePlanDish(food, "COMBINED_TYPE2", meal, profile));
}

export function canReplacePlanDish(food: Food, mode: PlanningMode | undefined, meal: MealType, profile: Profile) {
  const breakfastSide = mode === "COMBINED_TYPE2" && meal === "breakfast" && food.role === "SNACK";
  const slot = breakfastSide ? "snack" : catalogMeal(meal);
  if (!food.meals.includes(slot) || food.catalogUse === "personal" || food.isHistoricalOnly || !allowedFood(food, profile)) return false;
  // Offline fixtures have no catalog metadata and are never submitted to the optimizer.
  if (!mode && !food.catalogUse) return true;
  if (mode !== "COMBINED_TYPE2" || !isListedFood(food) || (food.catalogUse !== "type2" && food.catalogUse !== "estimate")
    || food.type2PlanEligible !== true) return false;
  if (meal === "breakfast" && food.role !== "COMPOSITE_DISH" && !breakfastSide) return false;
  if (slot === "snack" && food.role !== "SNACK") return false;
  if ((meal === "lunch" || meal === "dinner") &&
      !["MAIN_STARCH", "PROTEIN_DISH", "VEGGIE_DISH", "SOUP"].includes(food.role ?? "")) return false;
  if (food.catalogUse === "estimate") return food.nutritionBasis === "INGREDIENT_SUM_PER_SERVING";
  if (food.nutritionBasis === "NHOM_RECIPE") return true;
  return food.nutritionBasis === "NIN_SOURCE_PORTION" && !profile.allergies.length && !profile.excludedFoods.length;
}
