import type {
  Food,
  MealChangeIntent,
  Plan,
  PlanItem,
  Profile,
} from "../../../types";
import { allowedFood, allergyScreeningIssue, hasFishIngredient, sumNutrition } from "../../../utils";
import { canReplacePlanDish } from "./planDishSelection";
import { catalogMeal } from "./energyBands";
import {
  foodAllergenLabel,
  foodAllergenTag,
} from "../../catalog/utils/foodLabels";

export function matchesDishTerm(food: Food, term: string, forExclusion = false) {
  const phrase = (value: string) => {
    let text = value.normalize("NFC").toLocaleLowerCase("vi");
    if (/^[\x00-\x7F]*$/.test(term))
      text = text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d");
    return ` ${text
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim()} `;
  };
  const needle = phrase(term);
  const chicken = !forExclusion && [" gà ", " ga "].includes(needle);
  return [food.name, ...food.ingredients.map((i) => i.name)].some((name) => {
    let words = phrase(name);
    if (chicken) {
      words = words.replace(/ (?:trứng|trung|đậu|dau|hột|hot|mỡ|mo) (?:gà|ga)(?= )| (?:gà tây|ga tay)(?= )/gu, " ");
    }
    return words.includes(needle);
  });
}

export { allowedFood as chatDishAllowed };

export function chatDishRestrictionReasons(food: Food, profile: Profile) {
  const reasons: string[] = [];
  const allergyTags = new Set(profile.allergies.map(foodAllergenTag));
  const conflicts = food.allergens.filter((tag) =>
    allergyTags.has(foodAllergenTag(tag)),
  );
  if (conflicts.length && food.allergenScreening?.basis === "suggested")
    reasons.push(`Nguyên liệu gợi ý có thể chứa ${conflicts.map(foodAllergenLabel).join(", ")}.`);
  else if (conflicts.length)
    reasons.push(
      `Có dị nguyên đã khai trong hồ sơ: ${conflicts.map(foodAllergenLabel).join(", ")}.`,
    );
  if (allergyTags.has("ALLERGEN_SEAFOOD") && hasFishIngredient(food))
    reasons.push(
      "Hồ sơ ghi dị ứng hải sản, chưa rõ có bao gồm cá hay không.",
    );
  else if (allergyTags.has("ALLERGEN_FISH") && hasFishIngredient(food) && !conflicts.length)
    reasons.push("Tên món hoặc nguyên liệu có nhắc đến cá, trùng với dị ứng trong hồ sơ.");
  const excluded = profile.excludedFoods.filter((term) =>
    [food.name, ...food.ingredients.map((i) => i.name)].some((name) =>
      name
        .trim()
        .toLocaleLowerCase("vi")
        .includes(term.trim().toLocaleLowerCase("vi")),
    ),
  );
  if (excluded.length)
    reasons.push(
      `Có món hoặc nguyên liệu bạn đã chọn tránh: ${excluded.join(", ")}.`,
    );
  const issue = allergyScreeningIssue(food, profile);
  if (issue && !conflicts.length) reasons.push(issue);
  if (food.ingredientsComplete === false && profile.excludedFoods.length && !excluded.length)
    reasons.push("Chưa đủ dữ liệu để kiểm tra thực phẩm bạn chọn tránh.");
  if (!reasons.length && !allowedFood(food, profile))
    reasons.push("Chưa đáp ứng điều kiện kiểm tra theo hồ sơ hiện tại.");
  return reasons;
}

export function matchesRequestedIngredients(food: Food, intent?: MealChangeIntent) {
  return (intent?.preferredTerms || []).every(term => matchesDishTerm(food, term))
    && (!intent?.excludedTerms?.length || food.ingredientsComplete !== false)
    && !(intent?.excludedTerms || []).some(term => matchesDishTerm(food, term, true));
}

export function replacementFoods(
  foods: Food[],
  profile: Profile,
  plan: Plan,
  item: PlanItem,
  intent?: MealChangeIntent,
) {
  const current = foods.find((food) => food.id === item.dishId);
  return foods.filter(
    (food) =>
      canReplacePlanDish(food, plan.planningMode, item.meal, profile) &&
      (!intent?.keepDish || food.id === item.dishId) &&
      (!intent?.replaceDish || food.id !== item.dishId) &&
      (!current?.role || food.role === current.role) &&
      ((food.role !== "SNACK" && catalogMeal(item.meal) !== "snack") ||
        !plan.items.some(other => other.id !== item.id && other.dishId === food.id)) &&
      matchesRequestedIngredients(food, intent),
  );
}

export function replacementPortions(
  food: Food,
  item: PlanItem,
  intent?: MealChangeIntent,
  api = true,
) {
  const rules = food.servingRules || { min: 0.5, max: 3, step: 0.5 };
  if (rules.step <= 0) return [];
  const requested =
    intent?.requestedServings ??
    (intent?.servingFactor === undefined
      ? undefined
      : item.servingMultiplier * intent.servingFactor);
  const first = Math.ceil(rules.min / rules.step) * rules.step;
  return Array.from(
    { length: Math.max(0, Math.floor((rules.max - first) / rules.step) + 1) },
    (_, i) => Number((first + i * rules.step).toFixed(6)),
  ).filter(
    (amount) =>
      (!api || (Number.isInteger(amount * 2) && amount <= 3)) &&
      (item.meal !== "breakfast" || food.role !== "SNACK" || amount === 0.5 || amount === 1) &&
      (item.meal !== "breakfast" || food.role !== "COMPOSITE_DISH" || amount === 1) &&
      (requested === undefined || Math.abs(requested - amount) < 1e-8) &&
      (!intent?.servingDirection ||
        Math.sign(amount - item.servingMultiplier) === intent.servingDirection),
  );
}

export function rankedReplacements(
  foods: Food[],
  profile: Profile,
  plan: Plan,
  item: PlanItem,
  intent?: MealChangeIntent,
  api = true,
) {
  const before = sumNutrition([item], foods);
  const dayBefore = sumNutrition(plan.items, foods);
  return replacementFoods(foods, profile, plan, item, intent)
    .flatMap((food) => {
      const portions = replacementPortions(food, item, intent, api)
        .flatMap((amount) => {
          if (food.id === item.dishId && amount === item.servingMultiplier)
            return [];
          const nextItem = {
            ...item,
            dishId: food.id,
            servingMultiplier: amount,
            nutrition: undefined,
          };
          const nutrition = sumNutrition([nextItem], foods);
          const after = intent?.wholeDay
            ? sumNutrition(
                plan.items.map((row) => (row.id === item.id ? nextItem : row)),
                foods,
              )
            : nutrition;
          const original = intent?.wholeDay ? dayBefore : before;
          if (
            !Object.entries(intent?.nutrientDirections || {}).every(
              ([key, direction]) => {
                const field = key as keyof typeof after;
                return (
                  after[field] != null &&
                  original[field] != null &&
                  Math.sign(after[field]! - original[field]!) === direction
                );
              },
            )
          )
            return [];
          const difference =
            before.energyKcal != null && nutrition.energyKcal != null
              ? Math.abs(nutrition.energyKcal - before.energyKcal)
              : Math.abs(amount - item.servingMultiplier) * 100;
          return [{ food, amount, nutrition, difference }];
        })
        .sort((a, b) => a.difference - b.difference);
      return portions.slice(0, 1);
    })
    .sort(
      (a, b) =>
        a.difference - b.difference ||
        a.food.name.localeCompare(b.food.name, "vi"),
    );
}
