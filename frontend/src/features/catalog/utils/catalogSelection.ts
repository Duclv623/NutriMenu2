import type { Food } from "../../../types";
import { number, servingLabel } from "../../../utils";

export function dishGi(food: Food): number | null {
  const gi = food.glycemicReview?.gi ?? food.type2GiReference?.gi ?? food.estimatedGi;
  return gi != null && Number.isFinite(gi) && gi >= 0 ? gi : null;
}

export function dishGl(food: Food): number | null {
  const gl = food.glycemicReview?.gl ?? food.type2GiReference?.screeningGl ?? food.glycemicLoad;
  return gl != null && Number.isFinite(gl) && gl >= 0 ? gl : null;
}

export function formatDishGi(gi: unknown, modeled = false) {
  if (typeof gi !== "number" || !Number.isFinite(gi) || gi < 0) return "—";
  return (modeled ? "≈ " : "") + number(gi, 1);
}

export function workbookGiLabel(gi: number, digits: number) {
  return gi === 0 ? "GI 0 (quy ước)" : "GI ước tính " + number(gi, digits);
}

export function isListedFood(food: Food) {
  return food.listed !== false && !food.isHistoricalOnly;
}

export function supportsFoodPreferences(food: Food) {
  return food.catalogUse !== "personal";
}

export function groupCatalogFoods(foods: Food[]): Food[][] {
  const groups = new Map<string, Food[]>();
  for (const food of foods) {
    const key = food.catalogUse === "type2" || food.catalogUse === "estimate" || food.catalogUse === "lookup"
      ? "name:" + food.name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("vi")
      : "id:" + food.id;
    const group = groups.get(key);
    if (group) group.push(food);
    else groups.set(key, [food]);
  }
  return Array.from(groups.values());
}

export function variantLabel(food: Food) {
  const source = food.nutritionBasis === "INGREDIENT_SUM_PER_SERVING" ? "Công thức NutriMenu"
    : food.nutritionBasis === "NHOM_RECIPE" ? "Công thức nhóm"
    : food.sourceRecordId || food.nutritionBasis === "NIN_SOURCE_PORTION" ? "Viện Dinh dưỡng" : "Công thức chung";
  return [source, servingLabel(food), food.recipeSource].join(" · ");
}

export function dishChoices(foods: Food[]): [string, string][] {
  const labels = new Map<string, string>();
  for (const group of groupCatalogFoods(foods)) {
    for (const food of group) {
      labels.set(food.id, group.length > 1 ? food.name + " · " + variantLabel(food) : food.name);
    }
  }
  return foods.map(food => [food.id, labels.get(food.id)!]);
}
