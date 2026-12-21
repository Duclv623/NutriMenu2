import { request } from "../../../lib/api";
import type { IngredientGroup } from "../../../data/ingredientGroups";
import type { CatalogMeal, CatalogNutrients, CookingIngredients, Food } from "../../../types";
import { isCurrentCatalogCode } from "../../../utils";
import { foodCategoryLabel } from "../utils/foodLabels";
import catalogGuides from "../../../../../BackendNutriMenu/foodcatalogservice/src/main/resources/catalog/cooking-guides.json";

const cookingGuides = catalogGuides as Record<string, { ingredients: CookingIngredients; steps: string[] }>;

export type Dish = {
  recipeLocked?: boolean;
  diabeticCookingTip?: string;
  createdByUserId?: number | null;
  catalogUse?: Food["catalogUse"];
  type2PlanEligible?: boolean;
  recipeServings?: number;
  cookingMethod?: string;
  giLevel?: Food["giLevel"];
  cholesterolMg?: number | null;
  estimatedGi?: number | null; giModeled?: boolean; glycemicLoad?: number | null;
  code: string; recipePreparation?: string; sourceRecordId?: string; sourceUrl?: string; nutritionBasis?: string;
  nutritionQualityJson?: string; solverEligible?: boolean; servingWeightBasis?: string;
  id: number; nameVi: string; role: string; householdUnitLabel: string; imageUrl?: string;
  imageSourceUrl?: string; imageCredit?: string;
  standardServingCookedG: number | null; mealSlots: string[]; medicalTags: string[];
  recipeBreakdown: {
    ingredientGroup?: IngredientGroup;
    ingredientId: number; ingredientNameVi: string; rawWeightG: number | null; sourceAmountText?: string;
    recipeWeightG?: number | null; mainIngredient?: boolean; isMainIngredient?: boolean;
  }[];
  energyKcal: number | null; netCarbG: number | null; proteinG: number | null; fatG: number | null; fiberG: number | null; sodiumMg: number | null;
  preparationSteps: string[]; preparationGuideKind?: string;
  cookingIngredients?: Food["cookingIngredients"];
  allergenScreening?: Food["allergenScreening"];
  glycemicReview?: Food["glycemicReview"];
  minServingScaledX2: number; maxServingScaledX2: number; stepServingScaledX2: number;
};

const slots: Record<string, CatalogMeal> = {
  BREAKFAST: "breakfast", LUNCH: "lunch", DINNER: "dinner", SNACK: "snack",
  MORNING_SNACK: "snack", AFTERNOON_SNACK: "snack", EVENING_SNACK: "snack",
};

export function toFood(dish: Dish): Food {
  let quality: {
    perAllergenEvidence?: Food["allergenEvidence"];
    nonQuantifiedSourceAnnotations?: { name_vi?: string; nameSourceText?: string }[];
    blockingOcrUncertainties?: unknown[];
    imageSha256?: string;
    ingredientListReview?: { imageSha256?: string };
    carbohydrateDefinition?: string;
    browseStudyReference?: boolean;
    type2ReferenceEligible?: boolean;
    glycemicEvidence?: { status?: string; reference?: Food["type2GiReference"]; screeningGl?: number };
  } = {};
  let qualityKnown = true;
  try {
    const parsed = JSON.parse(dish.nutritionQualityJson || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid source quality");
    quality = parsed;
  } catch { qualityKnown = false; }
  const ingredients = dish.recipeBreakdown.map(row => ({
    ...(row.ingredientGroup && { ingredientGroup: row.ingredientGroup }),
    id: String(row.ingredientId), name: row.ingredientNameVi, grams: row.rawWeightG ?? null, sourceAmountText: row.sourceAmountText,
    ...(dish.catalogUse === "personal" && {
      recipeWeightG: row.recipeWeightG ?? row.rawWeightG,
      mainIngredient: row.mainIngredient ?? row.isMainIngredient ?? false,
    }),
  }));
  const annotations = Array.isArray(quality.nonQuantifiedSourceAnnotations) ? quality.nonQuantifiedSourceAnnotations : [];
  const sourceNotes = annotations.map((note, index) => ({
    id: `${dish.id}-source-note-${index}`, name: note.name_vi || note.nameSourceText || "",
    grams: null, sourceAmountText: "Nguồn chưa ghi định lượng riêng",
  })).filter(note => note.name && !ingredients.some(row => row.name.trim().toLowerCase() === note.name.trim().toLowerCase()));
  ingredients.push(...sourceNotes);
  const ingredientsComplete = ingredients.length > 0 && (!dish.sourceRecordId || qualityKnown) && !sourceNotes.length && !(quality.blockingOcrUncertainties || []).length;
  const reviewedIngredientList = Boolean(quality.imageSha256) &&
    quality.imageSha256 === quality.ingredientListReview?.imageSha256;
  const nutrition = {
    energyKcal: dish.energyKcal, netCarbG: dish.netCarbG, proteinG: dish.proteinG, fatG: dish.fatG,
    fiberG: dish.fiberG, sodiumMg: dish.sodiumMg,
  };
  if (!Object.values(nutrition).every(value => value === null || Number.isFinite(value))) throw new Error("Món ăn có số liệu dinh dưỡng không hợp lệ.");
  const evidence = quality.glycemicEvidence;
  const type2GiReference = evidence?.status === "COMPARABLE_PUBLISHED_GI" && evidence.reference
    ? { ...evidence.reference, screeningGl: evidence.screeningGl }
    : undefined;
  const catalogUse = dish.catalogUse ?? "reserve";
  const meals = [...new Set(dish.mealSlots.map(slot => slots[slot]).filter(Boolean))];
  const guide = dish.createdByUserId == null && dish.catalogUse !== "personal" && Object.hasOwn(cookingGuides, dish.code)
    ? cookingGuides[dish.code] : undefined;
  const catalogSteps = dish.preparationGuideKind === "catalog_recipe" && dish.preparationSteps?.length
    ? dish.preparationSteps : guide?.steps;
  const screening = dish.allergenScreening;
  const allergenScreening = screening && Array.isArray(screening.detected) &&
    Array.isArray(screening.unresolved) && Array.isArray(screening.unclearIngredients)
    ? screening : undefined;
  const allergens = new Set(dish.medicalTags.filter(t => t.startsWith("ALLERGEN_")));
  for (const tag of allergenScreening?.detected ?? []) allergens.add(tag);
  const allergenEvidence = Object.fromEntries(Object.entries(quality.perAllergenEvidence ?? {})
    .filter(([, finding]) => typeof finding?.status === "string"));
  for (const [tag, finding] of Object.entries(allergenEvidence))
    if (finding.status === "PRESENT") allergens.add(tag);
  return {
    id: String(dish.id), name: dish.nameVi, category: foodCategoryLabel(dish.role), role: dish.role,
    ...(catalogUse === "personal" && {
      recipeServings: dish.recipeServings ?? 1, cookingMethod: dish.cookingMethod,
      mealSlots: meals.map(meal => meal.toUpperCase()),
    }),
    description: dish.householdUnitLabel, image: dish.imageUrl || "", emoji: "🥗", color: "#81b29a",
    imageSourceUrl: dish.imageSourceUrl, imageCredit: dish.imageCredit,
    cholesterolMg: dish.cholesterolMg,
    giLevel: dish.giLevel, estimatedGi: dish.estimatedGi, giModeled: dish.giModeled, glycemicLoad: dish.glycemicLoad,
    grams: dish.standardServingCookedG, minutes: null, meals,
    allergenEvidence,
    allergens: [...allergens], allergenScreening, ingredients, nutrition,
    cookingIngredients: dish.cookingIngredients ?? guide?.ingredients,
    glycemicReview: dish.glycemicReview,
    steps: catalogSteps ?? (dish.recipePreparation ? [dish.recipePreparation] : dish.preparationSteps ?? []),
    preparationGuideKind: catalogSteps ? "catalog_recipe" : dish.preparationGuideKind,
    ingredientsComplete,
    exclusionIngredientsComplete: ingredientsComplete ||
      (dish.recipeBreakdown.length > 0 && !annotations.length && reviewedIngredientList),
    ingredientBasis: dish.nutritionBasis === "NHOM_RECIPE" || dish.nutritionBasis === "INGREDIENT_SUM_PER_SERVING" ? "raw" : dish.sourceRecordId || isCurrentCatalogCode(dish.code) ? "source" : "raw",
    recipeSource: dish.code, catalogUse, listed: catalogUse !== "reserve",
    catalogSelectable: catalogUse !== "reserve", isHistoricalOnly: false,
    sourceRecordId: dish.sourceRecordId, sourceUrl: dish.sourceUrl, nutritionBasis: dish.nutritionBasis,
    carbohydrateDefinition: quality.carbohydrateDefinition || (dish.code.startsWith("NIN_") ? "UNSPECIFIED_SOURCE_CARBS" : null),
    nutritionQualityJson: dish.nutritionQualityJson, solverEligible: dish.solverEligible,
    type2PlanEligible: dish.type2PlanEligible === true,
    type2ReferenceEligible: quality.type2ReferenceEligible === true, type2GiReference,
    browseStudyReference: quality.browseStudyReference === true,
    servingWeightBasis: dish.servingWeightBasis, householdUnitLabel: dish.householdUnitLabel,
    servingRules: { min: (dish.minServingScaledX2 ?? 1) / 2, max: (dish.maxServingScaledX2 ?? 6) / 2,
      step: (dish.stepServingScaledX2 ?? 1) / 2 },
  };
}

export type CatalogPage = { content: Food[]; total: number; roles: string[] };

export type PersonalRecipe = {
  nameVi: string;
  imageUrl?: string;
  dishRole: string;
  cookingMethod: string;
  mealSlots: string[];
  recipeServings: number;
  householdUnitLabel: string;
  recipeItems: { ingredientId: number; rawWeightG: number; mainIngredient: boolean }[];
  preparationSteps: string[];
};

const recipePath = "/foods/tools/users/me/custom-dishes";

export const foodService = {
  previewRecipe: (recipe: PersonalRecipe) =>
    request<CatalogNutrients>(recipePath + "/preview", { method: "POST", body: JSON.stringify(recipe) }),
  saveRecipe: async (recipe: PersonalRecipe, id?: string) => {
    const path = id ? recipePath + "/" + encodeURIComponent(id) : recipePath;
    return toFood(await request<Dish>(path, { method: id ? "PUT" : "POST", body: JSON.stringify(recipe) }));
  },
  deleteRecipe: (id: string) =>
    request<void>(recipePath + "/" + encodeURIComponent(id), { method: "DELETE" }),
  search: async (query: string, signal: AbortSignal): Promise<CatalogPage> => {
    const page = await request<{ content: Dish[]; total: number; roles: string[] }>(
      "/foods/search?" + query, { signal },
    );
    return { ...page, content: page.content.map(toFood) };
  },
  list: async () => (await request<Dish[]>("/foods")).map(toFood),
  get: async (id: string, historical = false, signal?: AbortSignal) =>
    toFood(await request<Dish>("/foods/" + encodeURIComponent(id) + (historical ? "?historical=true" : ""), { signal })),
  preferences: () => request<{ favorites: string[]; disliked: string[] }>("/foods/preferences"),
  favorite: (id: string, selected: boolean) =>
    request<void>(`/me/favorites/${encodeURIComponent(id)}`, {
      method: selected ? "PUT" : "DELETE",
    }),
};
