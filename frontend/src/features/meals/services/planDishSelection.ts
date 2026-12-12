import type { Food, MealType, PlanningMode, Profile } from "../../../types";
import { allowedFood } from "../../../utils";
import { isListedFood } from "../../catalog/utils/catalogSelection";

export function canIncludePlanDish(food: Food, profile: Profile, disliked: string[] = []) {
  return !disliked.includes(food.id) && (["breakfast", "lunch", "dinner", "snack"] as const)
    .some(meal => canReplacePlanDish(food, "COMBINED_TYPE2", meal, profile));
}

export function canReplacePlanDish(food: Food, mode: PlanningMode | undefined, meal: MealType, profile: Profile) {
  if (food.catalogUse === "personal" || food.isHistoricalOnly || !allowedFood(food, profile)) return false;
  // Offline fixtures have no catalog metadata and are never submitted to the optimizer.
  if (!mode && !food.catalogUse) return food.meals.includes(meal);
  if (mode !== "COMBINED_TYPE2" || !isListedFood(food) || food.catalogUse !== "type2"
    || food.type2PlanEligible !== true) return false;
  if ((meal === "snack") !== (food.role === "SNACK")) return false;
  if (food.nutritionBasis === "NHOM_RECIPE") return food.meals.includes(meal);
  return food.nutritionBasis === "NIN_SOURCE_PORTION" && !profile.allergies.length && !profile.excludedFoods.length;
}
