import { allergenLabels, foodAllergenTag } from "./features/catalog/utils/foodLabels";
import { shoppingRecipe } from "./features/shopping/rules";
import { API_MODE } from "./lib/config";
import { demoPaceOption } from "./features/profile/services/weightManagement";
import type {
  CatalogNutrients,
  Food,
  Ingredient,
  MealType,
  Nutrients,
  Plan,
  PlanItem,
  Profile,
} from "./types";
export function localDate(value = new Date()) {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function validDate(value: string | null): value is string {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
}
export function dateLabel(
  date: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: "long",
    day: "numeric",
    month: "long",
  },
) {
  return new Intl.DateTimeFormat("vi-VN", options).format(
    new Date(date + "T12:00:00"),
  );
}
export function planOptionLabel(plan: Plan, plans: Plan[]) {
  const date = dateLabel(plan.date, { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
  return plans.some(other => other.id !== plan.id && other.date === plan.date)
    ? `${date} · Mã ${plan.id} · Bản ${plan.version}`
    : date;
}
export function addDays(date: string, count: number) {
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + count);
  return localDate(d);
}
export const CARBS_LABEL = "Carbs";

// Older plans, catalog notes and chat history can still use the previous label.
export const carbsText = (text: string) => text.replace(/\b(?:carb)?glucid\b/gi, CARBS_LABEL);

export const number = (n: number | null | undefined, digits = 0) =>
  n === null || n === undefined || !Number.isFinite(n)
    ? "Chưa có"
    : new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits }).format(
        n,
      );
export const scaleAmount = (amount: number | null | undefined, servingMultiplier = 1) =>
  typeof amount !== "number" ||
  !Number.isFinite(amount) ||
  !Number.isFinite(servingMultiplier)
    ? null
    : amount * servingMultiplier;
export const isPublishedGiCode = (code?: string | null) => code?.startsWith("GI_PUBLISHED_") === true;
export const isCurrentCatalogCode = (code: string) => code.startsWith("NIN_BULK_") || isPublishedGiCode(code);
export const isSourceFood = (food: Food) =>
  !!food.recipeSource && (isCurrentCatalogCode(food.recipeSource) || food.recipeSource.startsWith("NIN_REAL_"));
export function servingLabel(food: Food, servingMultiplier = 1) {
  const grams = scaleAmount(food.grams, servingMultiplier);
  if (grams !== null)
    return `${number(grams)} g${food.servingWeightBasis === "SOURCE_RAW_IMAGE_AMOUNT_NOT_COOKED" ? " theo định lượng nguồn" : ""}`;
  const label = food.householdUnitLabel?.replace(
    "theo ảnh nguồn (cơ sở có suy luận)",
    "tham khảo",
  );
  if (servingMultiplier !== 1 && label) return `${number(servingMultiplier, 2)} × ${label}`;
  return label || "Chưa có khối lượng khẩu phần";
}
export function ingredientWeightLabel(amount: unknown) {
  // Older cooking guides can provide a text amount instead of a numeric weight.
  if (typeof amount === "string") {
    const grams = amount.trim().match(/(?:^|\()(\d+(?:[.,]\d+)?)\s*g(?:\s+đề xuất)?\)?$/i);
    if (grams) amount = Number(grams[1].replace(",", "."));
  }
  return typeof amount === "number" && Number.isFinite(amount)
    ? `${number(amount, 2)} g`
    : "—";
}
export function ingredientAmount(ingredient: Ingredient, servingMultiplier = 1) {
  if (ingredient.sourceAmountText && servingMultiplier === 1)
    return ingredient.sourceAmountText;
  const grams = scaleAmount(ingredient.grams, servingMultiplier);
  if (grams !== null) return `${number(grams, 1)} g`;
  if (ingredient.sourceAmountText)
    return `${ingredient.sourceAmountText} × ${number(servingMultiplier, 2)}`;
  return "Chưa có định lượng";
}
export function planUsesHistoricalData(plan: Plan, foods: Food[]) {
  return (
    plan.dataMode === "api" &&
    plan.items.some((item) => {
      const food = foods.find((f) => f.id === item.dishId);
      return !food || food.isHistoricalOnly;
    })
  );
}
export function sourceNutritionNote(food: Food) {
  if (food.nutritionBasis === "INGREDIENT_SUM_PER_SERVING")
    return "Dinh dưỡng ước tính từ lượng nguyên liệu cho một khẩu phần. Hãy kiểm tra thành phần và nhãn dị ứng trước khi dùng.";
  if (food.nutritionBasis === "NHOM_RECIPE")
    return "Công thức của nhóm. Dinh dưỡng ước tính từ số gam nguyên liệu ăn được cho một khẩu phần, trước chế biến.";
  if (food.nutritionBasis === "NIN_SOURCE_PORTION")
    return "Số liệu tính theo đơn vị khẩu phần hiển thị. Các hiệu chỉnh và ước tính có ghi nguồn trong chi tiết món.";
  let estimated = false;
  try {
    const quality = JSON.parse(food.nutritionQualityJson || "{}");
    estimated = Object.values(quality.perFieldEvidence || {}).some(
      (evidence) =>
        typeof evidence === "object" &&
        evidence !== null &&
        /PROXY|ESTIMAT/.test(
          String((evidence as { method?: unknown }).method || ""),
        ),
    );
  } catch {
    /* A malformed quality record does not become evidence. */
  }
  return `${food.nutritionBasis?.includes("INFERRED") ? "Khẩu phần được suy ra từ ảnh nguồn, có ước tính." : "Dữ liệu dinh dưỡng theo thông tin nguồn hiện có."}${estimated ? " Một số chỉ số dinh dưỡng dùng dữ liệu ước tính bổ sung." : ""}`;
}
export const uid = () => crypto.randomUUID();
export const emptyNutrition = (): Nutrients => ({
  energyKcal: 0,
  netCarbG: 0,
  proteinG: 0,
  fatG: 0,
  fiberG: 0,
  sodiumMg: 0,
});
export function sumNutrition(
  items: PlanItem[],
  foods: Food[],
): CatalogNutrients {
  return items.reduce((total, item) => {
    const food = foods.find((f) => f.id === item.dishId);
    if (!food && !item.nutrition)
      throw new Error(
        `Thiếu dữ liệu món ${item.dishId}. Không thể tính tổng dinh dưỡng.`,
      );
    for (const key of Object.keys(total) as (keyof Nutrients)[]) {
      const value = item.nutrition
        ? scaleAmount(item.nutrition[key])
        : scaleAmount(food!.nutrition[key], item.servingMultiplier);
      total[key] =
        total[key] === null || value === null ? null : total[key]! + value;
    }
    return total;
  }, emptyNutrition() as CatalogNutrients);
}
// Never rebuild an API snapshot from today's catalog or replace unknown values with zeros.
export function planNutrition(plan: Plan, foods: Food[], meal?: MealType) {
  if (API_MODE === "api" || plan.dataMode === "api")
    return meal ? plan.summary?.byMeal[meal] : plan.summary?.planned;
  return sumNutrition(meal ? plan.items.filter(item => item.meal === meal) : plan.items, foods);
}

export function itemNutrition(item: PlanItem, food?: Food) {
  if (API_MODE === "api" || item.nutrition || !food) return item.nutrition;
  return sumNutrition([item], [food]);
}

export function hasFishIngredient(food: Food) {
  return food.allergens.some(tag => foodAllergenTag(tag) === "ALLERGEN_FISH") ||
    [food.name, ...food.ingredients.map(i => i.name)].some(name =>
      /(?:^|[^\p{L}\p{N}])cá(?:$|[^\p{L}\p{N}])/iu.test(name.normalize("NFC")),
    );
}

export function allergyScreeningIssue(food: Food, profile: Profile): string {
  if (!profile.allergies.length) return "";
  const requested = profile.allergies.map(foodAllergenTag);
  if (requested.some(tag => !Object.hasOwn(allergenLabels, tag)))
    return "Chưa đối chiếu được đầy đủ thông tin dị ứng trong hồ sơ.";
  const check = food.allergenScreening;
  if (check?.basis === "suggested")
    return "Danh sách nguyên liệu chỉ là gợi ý, chưa đủ để kiểm tra dị ứng.";
  if (check?.basis === "unavailable" ||
      (food.nutritionBasis === "NIN_SOURCE_PORTION" && check?.basis !== "image"))
    return "Chưa có dữ liệu thành phần từ nguồn để kiểm tra dị ứng.";
  if (check?.basis !== "image" && food.ingredientsComplete === false)
    return "Dữ liệu thành phần chưa đầy đủ để kiểm tra dị ứng và nguyên liệu cần tránh.";
  if (requested.includes("ALLERGEN_SEAFOOD")) requested.push("ALLERGEN_FISH");
  const uncertain = requested.filter(tag => check?.unresolved.includes(tag));
  if (!uncertain.length) return "";
  const names = check?.unclearIngredients.join(", ");
  return names
    ? `Chưa đủ thông tin về thành phần của ${names} để kiểm tra dị ứng.`
    : "Dữ liệu thành phần chưa đầy đủ để kiểm tra dị ứng.";
}

export function matchesFoodExclusion(food: Food, entry: string) {
  const ascii = /^[\x00-\x7f]+$/.test(entry);
  const words = (value: string, fold = ascii) => {
    const text = value.normalize("NFC").toLocaleLowerCase("vi");
    const normalized = fold ? text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d") : text;
    return new Set(normalized.match(/\p{L}+/gu) ?? []);
  };
  const terms = [...words(entry)];
  if (!terms.length) return false;
  const beef = terms.length === 2 && terms.includes(ascii ? "thit" : "thịt") && terms.includes(ascii ? "bo" : "bò");
  const matches = (name: string) => {
    if (beef && ascii && /[^\x00-\x7f]/.test(name)) {
      const tokens = words(name, false);
      return tokens.has("thịt") && tokens.has("bò");
    }
    const tokens = words(name);
    return terms.every(term => tokens.has(term));
  };
  return matches(food.name) || food.ingredients.some(i =>
    (beef && i.ingredientGroup === "BEEF") || matches(i.name),
  );
}

export function allowedFood(food: Food, profile: Profile) {
  if (allergyScreeningIssue(food, profile)) return false;
  if (food.ingredientsComplete === false && profile.excludedFoods.length) return false;
  const excludedAllergens = new Set(profile.allergies.map(foodAllergenTag));
  if ((excludedAllergens.has("ALLERGEN_SEAFOOD") || excludedAllergens.has("ALLERGEN_FISH"))
      && hasFishIngredient(food)) return false;
  return (
    !food.allergens.some((a) => excludedAllergens.has(foodAllergenTag(a))) &&
    !profile.excludedFoods.some(ex => matchesFoodExclusion(food, ex))
  );
}
export function mealProfileIssue(profile: Profile) {
  if (API_MODE === "api") return profile.mealProfileIssue ?? "";
  if (!profile.age)
    return "Hãy hoàn tất hồ sơ dinh dưỡng trước khi tạo thực đơn.";
  if (profile.age < 18)
    return "Chức năng tạo thực đơn dành cho người từ đủ 18 tuổi.";
  if (profile.pregnant || profile.specialDiet)
    return "Ứng dụng chưa hỗ trợ tạo thực đơn cho người mang thai hoặc có chế độ ăn đặc biệt.";
  if (!profile.stableType2Only)
    return "Chỉ hỗ trợ người mắc đái tháo đường típ 2 ổn định, đã xác nhận không có bệnh kèm trong hồ sơ. Nếu chưa rõ, hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng.";
  if (!profile.confirmed)
    return "Hãy kiểm tra thông tin sức khỏe, dị ứng và thực phẩm không ăn, sau đó xác nhận và lưu hồ sơ.";
  return demoPaceOption(profile, profile.weightPace ?? "MODERATE").unavailableReason ?? "";
}
export function assertEligible(profile: Profile) {
  const issue = mealProfileIssue(profile);
  if (issue) throw new Error(issue);
}

export function shoppingDetails(plan: Plan, foods: Food[]) {
  const lines: {
    item: PlanItem; food: Food; ingredient: Ingredient; multiplier: number; estimated: boolean;
  }[] = [];
  const map = new Map<
    string,
    { id: string; name: string; grams: number | null; details: string[] }
  >();
  const incompleteFoods = new Set<string>();
  for (const item of plan.items) {
    const food = foods.find((f) => f.id === item.dishId);
    if (!food) {
      incompleteFoods.add(item.name || `Món ${item.dishId}`);
      continue;
    }
    const recipe = shoppingRecipe(food);
    if ((food.ingredientsComplete === false && food.ingredients.length > 0) || !recipe.ingredients.length)
      incompleteFoods.add(food.name);
    try {
      const quality = JSON.parse(food.nutritionQualityJson || "{}");
      if (
        Array.isArray(quality.nonQuantifiedSourceAnnotations) &&
        quality.nonQuantifiedSourceAnnotations.length
      ) {
        incompleteFoods.add(food.name);
      }
    } catch {
      incompleteFoods.add(food.name);
    }
    if (!Number.isFinite(item.servingMultiplier) || item.servingMultiplier <= 0) {
      incompleteFoods.add(food.name);
      continue;
    }
    for (const ingredient of recipe.ingredients) {
      const estimated = recipe.estimated.has(ingredient);
      const multiplier = item.servingMultiplier / (estimated ? recipe.divisor : 1);
      lines.push({ item, food, ingredient, multiplier, estimated });
      const current = map.get(ingredient.id) || {
        id: ingredient.id,
        name: ingredient.name,
        grams: null,
        details: [],
      };
      if (
        ingredient.grams !== null &&
        Number.isFinite(ingredient.grams) &&
        ingredient.grams >= 0
      ) {
        current.grams = (current.grams || 0) + ingredient.grams * multiplier;
      } else {
        // Preserve source units (ml, quả, thìa...) rather than inventing grams.
        current.details.push(
          `${food.name}: ${ingredientAmount(ingredient, multiplier)}`,
        );
        if (!ingredient.sourceAmountText) incompleteFoods.add(food.name);
      }
      map.set(ingredient.id, current);
    }
  }
  return {
    ingredients: [...map.values()].sort((a, b) =>
      a.name.localeCompare(b.name, "vi"),
    ),
    incompleteFoods: [...incompleteFoods],
    lines,
  };
}
export function downloadFile(
  filename: string,
  content: string,
  type = "text/plain;charset=utf-8",
) {
  const url = URL.createObjectURL(new Blob(["\uFEFF", content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function safeUrl(value?: string) {
  if (!value) return undefined;
  try {
    const u = new URL(value, window.location.origin);
    return ["http:", "https:"].includes(u.protocol) ? u.href : undefined;
  } catch {
    return undefined;
  }
}
