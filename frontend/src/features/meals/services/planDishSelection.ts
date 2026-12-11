import type { Food, MealType, PlanningMode, Profile } from "../../../types";
import { allowedFood } from "../../../utils";
import { isListedFood } from "../../catalog/utils/catalogSelection";

export function canReplacePlanDish(food: Food, mode: PlanningMode | undefined, meal: MealType, profile: Profile) {
  if (food.isHistoricalOnly || !allowedFood(food, profile)) return false;
  const breakfastOption = (mode === "COMBINED_TYPE2" || mode === "TYPE2_REFERENCE")
    && meal === "breakfast" && food.role !== "SNACK";
  const accompaniment = mode === "COMBINED_TYPE2" && food.role === "SNACK" && meal !== "snack";
  if (!food.meals.includes(meal) && !breakfastOption && !accompaniment) return false;
  if (mode === "GENERAL_REFERENCE") {
    return food.nutritionBasis === "NIN_SOURCE_PORTION" && food.solverEligible === true;
  }
  if (!isListedFood(food) || food.catalogUse === "lookup") return false;
  if (mode === "COMBINED_TYPE2" || mode === "TYPE2_REFERENCE" || mode === "TEAM_TYPE2_REFERENCE") {
    if (food.catalogUse !== "type2" || food.type2ReferenceEligible !== true) return false;
    const team = food.nutritionBasis === "NHOM_RECIPE";
    if (mode === "TEAM_TYPE2_REFERENCE") return team;
    if (mode === "TYPE2_REFERENCE") return !team && !profile.allergies.length;
    return team || !profile.allergies.length;
  }
  return true;
}
