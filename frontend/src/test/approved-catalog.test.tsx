import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { createDemoData } from "../data/seed";
import { FoodLibraryView } from "../features/catalog/pages/FoodLibraryPage";
import { toFood } from "../features/catalog/services/foodService";
import { groupCatalogFoods, isListedFood } from "../features/catalog/utils/catalogSelection";
import { canIncludePlanDish, canReplacePlanDish } from "../features/meals/services/planDishSelection";
import { chatDishRestrictionReasons, replacementPortions } from "../features/meals/services/mealChangeOptions";
import type { CookingIngredients, Food } from "../types";

const state = createDemoData();
vi.mock("../lib/config", () => ({ API_MODE: "api", RAG_ENABLED: true }));
vi.mock("../store/UserDataProvider", () => ({ useApp: () => ({ userData: state, update: vi.fn(), toast: vi.fn() }) }));

const resource = (path: string) => JSON.parse(readFileSync(resolve("../BackendNutriMenu/foodcatalogservice/src", path), "utf8"));
const read = (file: string) => resource("test/resources/" +
  (["approved-dishes.json", "cooking-guides.json"].includes(file) ? "legacy/" : "catalog/") + file);
const current = (file: string) => resource("main/resources/catalog/" + file);
const approved: { type2: string[]; lookup: string[] } = read("approved-dishes.json");
const guides: Record<string, { ingredients: CookingIngredients; steps: string[] }> = read("cooking-guides.json");
type RecordName = {
  code: string; nameVi?: string; name?: string; role: string; prep?: string; lines?: { code: string; grams: number }[];
  type2ReferenceEligible?: boolean; availableExact?: string; giReference?: Food["type2GiReference"]; carbohydrateG?: number; gl?: number;
};
const team = read("team-recipes.json");
const glycemicReviews: Record<string, NonNullable<Food["glycemicReview"]>> = read("glycemic-reviews.json");
const teamNames = new Map<string, string>(team.ingredients.map((i: { code: string; name: string }) => [i.code, i.name]));
const records: RecordName[] = [...read("nin-dishes.json"), ...team.dishes];
const dishes = records.map((row, index): Parameters<typeof toFood>[0] => ({
  id: index + 1, code: row.code, nameVi: (row.nameVi ?? row.name)!, role: row.role,
  catalogUse: approved.type2.includes(row.code) ? "type2" : approved.lookup.includes(row.code) ? "lookup" : "reserve",
  nutritionBasis: row.code.startsWith("NHOM_") ? "NHOM_RECIPE" : "NIN_SOURCE_PORTION",
  nutritionQualityJson: JSON.stringify({
    type2ReferenceEligible: row.type2ReferenceEligible ?? (!!row.giReference || Number(row.availableExact) <= 9),
    glycemicEvidence: row.giReference && {
      status: "COMPARABLE_PUBLISHED_GI", reference: row.giReference,
      screeningGl: row.gl ?? row.giReference.gi * row.carbohydrateG! / 100,
    },
  }),
  householdUnitLabel: "phần theo nguồn", standardServingCookedG: null, mealSlots: ["LUNCH"],
  medicalTags: [], recipePreparation: row.prep,
  recipeBreakdown: (row.lines ?? []).map(line => ({ ingredientId: Number(line.code), ingredientNameVi: teamNames.get(line.code)!, rawWeightG: line.grams })),
  preparationSteps: guides[row.code]?.steps ?? [],
  cookingIngredients: guides[row.code]?.ingredients,
  preparationGuideKind: guides[row.code] ? "catalog_recipe" : "method_based",
  glycemicReview: glycemicReviews[row.code],
  minServingScaledX2: 1, stepServingScaledX2: 1, maxServingScaledX2: 2,
  energyKcal: index + 1, netCarbG: null, proteinG: null, fatG: null, fiberG: null, sodiumMg: null,
}));
const foods = dishes.map(toFood);
const library = () => render(<MemoryRouter><FoodLibraryView /></MemoryRouter>);

it("covers every public version lacking a GI reference with portion-specific, sourced evidence", () => {
  const rows: { code: string; giReference?: unknown }[] = [...read("nin-dishes.json"), ...team.dishes];
  const target = rows.filter(r => approved.type2.includes(r.code));
  // Keep the original reviews when a single-food match is promoted to the catalog.
  const reviewed = new Set(Object.keys(glycemicReviews));
  for (const row of target.filter(r => !r.giReference)) expect(reviewed.has(row.code)).toBe(true);
  for (const code of reviewed) {
    const row = target.find(r => r.code === code);
    expect(row).toBeDefined();
    if (row?.giReference) {
      expect(glycemicReviews[code].status).toBe("ESTIMATE");
      expect(row.giReference).toMatchObject({ gi: glycemicReviews[code].gi, availableCarbG: glycemicReviews[code].availableCarbG });
    }
  }
  for (const r of Object.values(glycemicReviews)) {
    expect(r.basis.trim().length).toBeGreaterThan(30);
    expect(r.sources.length).toBeGreaterThan(0);
    if (r.status === "ESTIMATE") expect(r.gl).toBeCloseTo(r.gi! * r.availableCarbG! / 100, 2);
    if (r.status === "INSUFFICIENT" || r.status === "GI_ONLY") expect(r.gl).toBeNull();
    if (r.status === "NOT_APPLICABLE") expect([r.gi, r.gl, r.availableCarbG]).toEqual([null, 0, 0]);
  }
  expect(glycemicReviews.NHOM_4003_BOILED.gl).toBe(4.85);
  expect(glycemicReviews.NIN_BULK_VPF_000287.basis).toContain("17,76 g");
  expect(glycemicReviews.NIN_BULK_VPF_000193.gl).toBeNull();
});

it("calculates a source-photo serving once and keeps partial ingredient contributions separate", () => {
  const bean = glycemicReviews.NIN_BULK_VPF_000070;
  expect(bean.ingredients?.[0]).toMatchObject({ amount: "80 g", availableCarbG: 6.32, gi: 23 });
  expect([bean.gi, bean.gl]).toEqual([23, 1.45]);
  expect(glycemicReviews.NHOM_4030_BOILED.gl).toBe(2.21);
  const pho = glycemicReviews.NIN_BULK_HAN_113045;
  expect(pho.ingredients?.find(i => i.name === "Bánh phở")).toMatchObject({ availableCarbG: 9.8904, gi: 40 });
  expect(pho.ingredients?.find(i => i.name === "Nước dùng")?.availableCarbG).toBeNull();
  expect([pho.gi, pho.gl, pho.availableCarbG]).toEqual([null, null, null]);
  const recipe = "NHOM_4030_PEANUT";
  state.foods = foods.filter(f => f.recipeSource === recipe);
  library();
  fireEvent.click(screen.getByRole("button", { name: "Đậu đũa trộn lạc rang" }));
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByText("GI").nextElementSibling).toHaveTextContent("—");
  expect(dialog.queryByText(/\bGL\b/)).toBeNull();
  expect(glycemicReviews[recipe].ingredients?.map(i => [i.gi, i.availableCarbG])).toEqual([
    [23, 7.191], [null, 1.395], [null, 0],
  ]);
});

it("shows reviewed GI and GL in dish details and keeps GI filters working", () => {
  state.foods = foods.filter(f => ["NHOM_4003_BOILED", "NIN_BULK_VPF_000098", "NIN_BULK_VPF_000287"].includes(f.recipeSource!));
  library();
  const filter = screen.getByLabelText("Lọc theo mức GI");
  fireEvent.change(filter, { target: { value: "MEDIUM" } });
  expect(screen.queryByText("GI")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Bí đỏ luộc" }));
  const detail = within(screen.getByRole("dialog"));
  expect(detail.getByText("GI").nextElementSibling).toHaveTextContent(/^66$/);
  expect(detail.getByText("GL").nextElementSibling).toHaveTextContent(/^4,9$/);
  expect(detail.queryByText(/GI (ước tính|giả định|tham chiếu)/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
  expect(within(filter).getAllByRole("option").map(option => option.textContent)).toEqual([
    "Tất cả mức GI", "GI thấp", "GI trung bình", "GI cao",
  ]);
  fireEvent.change(filter, { target: { value: "all" } });
  expect(screen.getByRole("button", { name: "Thịt vịt luộc" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Bánh bao nhân thịt" }));
  expect(within(screen.getByRole("dialog")).getByText("GI").nextElementSibling).toHaveTextContent("—");
});

it("shows the three workbook GI zeros under low GI and keeps missing values separate", () => {
  type WorkbookRow = Omit<Parameters<typeof toFood>[0], "id" | "role" | "energyKcal" | "recipeBreakdown" | "preparationSteps">
    & { dishRole: string; caloriesKcal: number };
  const workbook: { dishes: WorkbookRow[] } = current("food-catalog-vi-qa.json");
  const rows = workbook.dishes.filter(d => d.estimatedGi === 0);
  expect(rows.map(d => d.code).sort()).toEqual(["NM_PR_026", "NM_PR_028", "NM_PR_029"]);
  const eggs = rows.map((d, i) =>
    toFood({ ...d, id: i + 1, role: d.dishRole, energyKcal: d.caloriesKcal,
      recipeBreakdown: [], preparationSteps: [], giLevel: "LOW", type2PlanEligible: true }));
  state.foods = [...eggs, { ...eggs[0], id: "999", name: "Món thiếu GI", estimatedGi: null }];
  library();
  const filter = screen.getByLabelText("Lọc theo mức GI");
  fireEvent.change(filter, { target: { value: "LOW" } });
  expect(screen.queryByRole("button", { name: "Món thiếu GI" })).toBeNull();
  for (const egg of eggs) {
    fireEvent.click(screen.getByRole("button", { name: egg.name }));
    const detail = within(screen.getByRole("dialog"));
    expect(detail.getByText("GI").nextElementSibling).toHaveTextContent(/^0$/);
    expect(detail.getByText("GL").nextElementSibling).toHaveTextContent(/^0$/);
    expect(detail.getByText("Cholesterol").nextElementSibling).toHaveTextContent(
      egg.cholesterolMg!.toLocaleString("vi-VN") + " mg",
    );
    fireEvent.click(detail.getByRole("button", { name: "Đóng" }));
  }
  fireEvent.change(filter, { target: { value: "all" } });
  expect(screen.getByRole("button", { name: "Món thiếu GI" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Trứng gà luộc" })).toBeVisible();
});

it("shows only the modeled GI in the existing detail field for all six tofu dishes", () => {
  const models = current("glycemic-models.json");
  state.foods = dishes.filter(d => d.catalogUse === "type2" && d.nameVi.startsWith("Đậu phụ"))
    .map(d => toFood({ ...d, glycemicReview: undefined, estimatedGi: models[d.code].gi, giModeled: true }));
  expect(state.foods).toHaveLength(6);
  library();
  fireEvent.change(screen.getByLabelText("Lọc theo mức GI"), { target: { value: "LOW" } });
  for (const food of state.foods) {
    expect(screen.queryByText(/≈/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: food.name }));
    const detail = within(screen.getByRole("dialog"));
    const value = detail.getByText("GI").nextElementSibling;
    expect(value).toHaveTextContent(food.name === "Đậu phụ kho nấm" ? /^≈ 54,3$/ : /^≈ \d/);
    expect(detail.queryByText(/\bGL\b|GI (ước tính|tham chiếu|giả định)/)).toBeNull();
    fireEvent.click(detail.getByRole("button", { name: "Đóng" }));
  }
});

it("uses the catalog GI field and keeps it out of the portion calculator", () => {
  const source = dishes.find(d => d.code === "NHOM_4003_BOILED")!;
  state.foods = [toFood({ ...source, estimatedGi: 66, glycemicReview: undefined })];
  library();
  fireEvent.click(screen.getByRole("button", { name: "Bí đỏ luộc" }));
  const detail = within(screen.getByRole("dialog"));
  expect(detail.getByText("GI").nextElementSibling).toHaveTextContent(/^66$/);
  fireEvent.click(detail.getByRole("button", { name: "Khẩu phần" }));
  expect(detail.getByText("GI").nextElementSibling).toHaveTextContent(/^66$/);
});

it("provides usable ingredient quantities and distinct ordered steps for every public version", () => {
  expect(new Set(Object.keys(guides))).toEqual(new Set([...approved.type2, ...approved.lookup]));
  for (const food of foods.filter(isListedFood)) {
    const cooking = food.cookingIngredients!;
    expect(cooking).toEqual(guides[food.recipeSource!].ingredients);
    if (cooking.basis === "team") {
      expect(food.ingredients.length).toBeGreaterThan(0);
      expect(food.ingredients.every(i => i.name && i.grams! > 0)).toBe(true);
    } else {
      expect(cooking.items?.length).toBeGreaterThan(0);
      expect(cooking.items!.every(i => i.name.trim() && i.amount.trim())).toBe(true);
      expect(food.ingredientsComplete).toBe(false);
    }
    expect(new Set(food.steps).size).toBeGreaterThanOrEqual(3);
    expect(food.steps).toEqual(guides[food.recipeSource!].steps);
  }
});

it("links only the 690 workbook recipes to the current catalog and meal planner", () => {
  const classifications = current("approved-dishes.json");
  const steps = current("cooking-guides.json");
  const workbook: {
    ingredients: { vfcCode: string }[];
    dishes: { code: string; catalogUse: string; nutritionQualityJson: string; recipeItems: { ingredientCode: string; rawWeightG: number }[] }[];
  } = current("food-catalog-vi-qa.json");
  const codes = new Set(workbook.ingredients.map(row => row.vfcCode));
  expect(codes.size).toBe(554);
  expect(workbook.dishes).toHaveLength(690);
  expect(classifications.type2).toEqual([]);
  expect(classifications.lookup).toEqual([]);
  expect(new Set(Object.keys(steps))).toEqual(new Set(classifications.estimate));
  expect(new Set(workbook.dishes.map(row => row.code))).toEqual(new Set(classifications.estimate));
  for (const dish of workbook.dishes) {
    expect(dish.catalogUse).toBe("estimate");
    expect(JSON.parse(dish.nutritionQualityJson).type2ReferenceEligible).toBe(false);
    expect(steps[dish.code].steps.length).toBeGreaterThan(0);
    expect(dish.recipeItems.length).toBeGreaterThan(0);
    expect(dish.recipeItems.every(item => codes.has(item.ingredientCode) && item.rawWeightG > 0)).toBe(true);
  }
});

it("offers estimates only for an eligible slot and keeps them separate from published GI", () => {
  const food = toFood({
    ...dishes[0], id: 102, nameVi: "Phở gà", code: "NM_CO_002", role: "COMPOSITE_DISH",
    catalogUse: "estimate", type2PlanEligible: true, nutritionBasis: "INGREDIENT_SUM_PER_SERVING",
    mealSlots: ["BREAKFAST", "LUNCH", "DINNER"], estimatedGi: 40.1, glycemicLoad: 20.15, cholesterolMg: 0,
    nutritionQualityJson: JSON.stringify({ type2ReferenceEligible: false, glycemicEvidence: { status: "WEIGHTED_ESTIMATE" } }),
    recipeBreakdown: [
      { ingredientId: 7, ingredientNameVi: "Thịt gà", rawWeightG: 80, sourceAmountText: "Thịt gà (80 g đề xuất)" },
      { ingredientId: 8, ingredientNameVi: "Muối", rawWeightG: 0.25, sourceAmountText: "Muối (0,25 g đề xuất)" },
    ],
    glycemicReview: undefined, cookingIngredients: undefined, preparationSteps: [],
  });
  const profile = { ...state.profile, allergies: [], excludedFoods: [] };
  expect(food.type2GiReference).toBeUndefined();
  expect(food.ingredientBasis).toBe("raw");
  expect(canIncludePlanDish(food, profile)).toBe(true);
  expect(canIncludePlanDish({ ...food, type2PlanEligible: false }, profile)).toBe(false);
  expect(canIncludePlanDish({ ...food, catalogUse: "lookup" }, profile)).toBe(false);
  expect(canIncludePlanDish(food, { ...profile, excludedFoods: ["Thịt gà"] })).toBe(false);
  expect(canReplacePlanDish(food, "COMBINED_TYPE2", "dinner", profile)).toBe(false);
  state.foods = [food];
  library();
  fireEvent.click(screen.getByRole("button", { name: "Phở gà" }));
  const detail = within(screen.getByRole("dialog"));
  expect(detail.getByText("Thịt gà").nextElementSibling).toHaveTextContent(/^80 g$/);
  expect(detail.getByText("Muối").nextElementSibling).toHaveTextContent(/^0,25 g$/);
  expect(detail.getByText("GI").nextElementSibling).toHaveTextContent(/^40,1$/);
  expect(detail.getByText("GL").nextElementSibling).toHaveTextContent(/^20,2$/);
  expect(detail.getByText("Cholesterol").nextElementSibling).toHaveTextContent(/^0 mg$/);
  expect(detail.queryByText("Dinh dưỡng ước tính")).toBeNull();
  expect(detail.queryByText(/nguồn dữ liệu/i)).toBeNull();
  const tabs = within(detail.getByLabelText("Thông tin món ăn"));
  expect(tabs.getAllByRole("button").map(button => button.textContent)).toEqual([
    "Nguyên liệu", "Cách chuẩn bị", "Khẩu phần", "So sánh",
  ]);
});

it("preserves a recipe supplied by the API and keeps personal recipes separate", () => {
  const dish = dishes.find(row => row.code === "NIN_BULK_HAN_111022")!;
  const steps = ["Rửa nguyên liệu.", "Nấu theo công thức đã cập nhật."];
  const ingredients: CookingIngredients = { basis: "suggested", items: [{ name: "Gừng", amount: "2 g" }] };
  const updated = toFood({ ...dish, preparationGuideKind: "catalog_recipe", preparationSteps: steps, cookingIngredients: ingredients });
  expect(updated.steps).toEqual(steps);
  expect(updated.cookingIngredients).toEqual(ingredients);
  const personal = toFood({ ...dish, cookingIngredients: undefined, preparationSteps: [], createdByUserId: 10, catalogUse: "personal", recipePreparation: "Hấp chín." });
  expect(personal.cookingIngredients).toBeUndefined();
  expect(personal.steps).toEqual(["Hấp chín."]);
});

it("retains the 342 reviewed names in the reference dataset and distinguishes personal recipes", () => {
  const publicFoods = foods.filter(isListedFood);
  expect(publicFoods).toHaveLength(368);
  expect(foods.filter(food => !isListedFood(food))).toHaveLength(792);
  expect(groupCatalogFoods(publicFoods.filter(food => food.catalogUse === "type2"))).toHaveLength(342);
  expect(groupCatalogFoods(publicFoods.filter(food => food.catalogUse === "lookup"))).toHaveLength(0);
  state.foods = [...foods];
  library();
  expect(screen.getByText("342 kết quả")).toBeVisible();
  expect(screen.getByText("Trang 1 / 29")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
  expect(screen.getByText("Trang 2 / 29")).toBeVisible();
  const publicFood = publicFoods[0];
  const personal = { ...publicFood, id: "personal", catalogUse: undefined };
  expect(groupCatalogFoods([publicFood, personal])).toHaveLength(2);
});

it("shows one detail view for a shared name and opens the recipe matching the meal filter", () => {
  const variants = foods.filter(food => food.name === "Bún riêu cua" && isListedFood(food));
  expect(variants).toHaveLength(3);
  const meals = ["breakfast", "lunch", "dinner"] as const;
  state.foods = variants.map((food, index) => ({ ...food, meals: [meals[index]] }));
  library();
  fireEvent.change(screen.getByLabelText("Tìm tên món ăn"), { target: { value: "bun rieu cua" } });
  expect(screen.getByText("1 kết quả")).toBeVisible();
  expect(screen.queryByText("Chỉ tra cứu")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Bún riêu cua" }));
  const grouped = within(screen.getByRole("dialog"));
  expect(grouped.queryByRole("combobox")).toBeNull();
  fireEvent.click(grouped.getByRole("button", { name: "Đóng" }));
  for (const [index, food] of variants.entries()) {
    fireEvent.change(screen.getByLabelText("Lọc theo bữa"), { target: { value: meals[index] } });
    fireEvent.click(screen.getByRole("button", { name: food.name }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.queryByRole("combobox")).toBeNull();
    expect(dialog.getByText(String(food.nutrition.energyKcal), { selector: "dd", exact: false })).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: "Nguyên liệu" }));
    expect(dialog.getAllByText(food.cookingIngredients!.items![0].name).length).toBeGreaterThan(0);
    fireEvent.click(dialog.getByRole("button", { name: "Cách chuẩn bị" }));
    expect(within(dialog.getByRole("list", { name: "Các bước chuẩn bị" })).getAllByRole("listitem").map(li => li.textContent)).toEqual(food.steps);
    fireEvent.click(dialog.getByRole("button", { name: "Đóng" }));
  }
});

it("shows Carbs with the same serving value on a NIN dish card and in its nutrition table", () => {
  const food = foods.find(f => f.recipeSource === "NIN_BULK_VPF_000287")!;
  state.foods = [{ ...food, nutrition: { ...food.nutrition, netCarbG: 17.76 },
    nutritionQualityJson: JSON.stringify({ portionReviewNote: "17,76 g Glucid theo nguồn NIN." }) }];
  library();
  expect(screen.getByLabelText("Dinh dưỡng mỗi khẩu phần")).toHaveTextContent("Carbs 17,8 g");
  fireEvent.click(screen.getByRole("button", { name: food.name }));
  const label = within(screen.getByRole("dialog")).getByText("Carbs", { selector: "dt" });
  expect(label.nextElementSibling).toHaveTextContent("17,8 g");
  expect(screen.getByRole("dialog")).toHaveTextContent("17,76 g Carbs theo nguồn NIN.");
  expect(screen.getByRole("dialog")).not.toHaveTextContent(/glucid/i);
});

it("shows meal tags and nutrition below the photo and zooms photos from both views", () => {
  const food = { ...foods.find(f => f.recipeSource === "NHOM_4030_PEANUT")!,
    recipeSource: "NM_VE_039", image: "/api/food-images/NM_VE_039.webp" };
  state.foods = [{ ...food, meals: ["breakfast"], nutrition: {
    ...food.nutrition, energyKcal: 137, netCarbG: 0.4, proteinG: 22.8, fatG: 0, sodiumMg: null,
  } }];
  library();
  const card = within(screen.getByRole("article"));
  expect(card.queryByText(/Carbs? (thấp|trung bình|cao)/)).toBeNull();
  expect(card.getByText("Bữa sáng")).toBeVisible();
  const summary = card.getByLabelText("Dinh dưỡng mỗi khẩu phần");
  expect(summary).toHaveTextContent("137 kcal");
  expect(summary).toHaveTextContent("Carbs 0,4 g");
  expect(summary).toHaveTextContent("Đạm 22,8 g");
  const zoom = `Phóng to ảnh ${food.name}`;
  fireEvent.click(card.getByRole("button", { name: zoom }));
  expect(within(screen.getByRole("dialog")).getByRole("img")).toHaveAttribute("src", card.getByRole("img").getAttribute("src"));
  fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
  fireEvent.click(card.getByRole("button", { name: food.name }));
  const detail = screen.getByRole("dialog", { name: "Chi tiết món ăn" });
  expect(within(detail).getByText("Năng lượng")).toBeVisible();
  expect(within(detail).getByText("Chất béo")).toBeVisible();
  expect(within(detail).queryByText("Natri")).toBeNull();
  expect(detail).not.toHaveTextContent(/Ảnh minh họa|Chưa có thời gian nấu|Phiên bản món ăn|Chờ bổ sung dữ liệu/);
  const detailPhoto = within(detail).getByRole("button", { name: zoom });
  detailPhoto.focus();
  fireEvent.click(detailPhoto);
  expect(screen.getByRole("dialog", { name: food.name })).toBeVisible();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: food.name })).toBeNull();
  expect(detail).toBeVisible();
  expect(detailPhoto).toHaveFocus();
});

it("keeps reserve variants out of favorites and restricts type 2 changes by catalog use and allergy", () => {
  const selected = foods.find(food => food.recipeSource === "NHOM_4003_BOILED")!;
  const reserved = foods.find(food => food.recipeSource === "NIN_BULK_VPF_000063")!;
  state.foods = [reserved, selected];
  state.favorites = [reserved.id, selected.id];
  render(<MemoryRouter><FoodLibraryView favoritesOnly /></MemoryRouter>);
  expect(screen.getByText("1 kết quả")).toBeVisible();
  expect(screen.queryByText("2 phiên bản")).toBeNull();
  const profile = { ...state.profile, allergies: [], excludedFoods: [] };
  const allowed = foods.filter(food => canReplacePlanDish(food, "COMBINED_TYPE2", "lunch", profile));
  expect(allowed).toHaveLength(0);
  expect(allowed.every(food => approved.type2.includes(food.recipeSource!))).toBe(true);
  const allergy = { ...profile, allergies: ["Cá"] };
  const recipe = { ...selected, ingredientsComplete: true, type2PlanEligible: true };
  expect(canReplacePlanDish(recipe, "COMBINED_TYPE2", "lunch", allergy)).toBe(true);
  expect(canReplacePlanDish({ ...recipe, allergens: ["ALLERGEN_FISH"] }, "COMBINED_TYPE2", "lunch", allergy)).toBe(false);
  expect(canReplacePlanDish({ ...recipe, nutritionBasis: "NIN_SOURCE_PORTION" }, "COMBINED_TYPE2", "lunch", allergy)).toBe(false);
});

it("uses source screening for allergies without certifying the whole recipe for arbitrary exclusions", () => {
  const profile = { ...state.profile, allergies: ["Trứng", "Hải sản"], excludedFoods: [] };
  const original = dishes.find(d => d.code === "NIN_BULK_VPF_000072")!;
  const tofu = toFood({ ...original, allergenScreening: {
    basis: "image", detected: ["ALLERGEN_SOY"], unresolved: [], unclearIngredients: [],
  } });
  expect(tofu.ingredientsComplete).toBe(false);
  expect(chatDishRestrictionReasons(tofu, profile)).toEqual([]);
  for (const mode of ["COMBINED_TYPE2", "TYPE2_REFERENCE"] as const) {
    // Image screening supports browsing. The new planner requires a complete recipe here.
    expect(canReplacePlanDish(tofu, mode, "lunch", profile)).toBe(false);
    expect(canReplacePlanDish(toFood(original), mode, "lunch", profile)).toBe(false);
    expect(canReplacePlanDish(tofu, mode, "lunch", { ...profile, allergies: ["Đậu nành"] })).toBe(false);
    expect(canReplacePlanDish(tofu, mode, "lunch", { ...profile, allergies: ["Không rõ"] })).toBe(false);
    expect(canReplacePlanDish(tofu, mode, "lunch", { ...profile, excludedFoods: ["hành"] })).toBe(false);
  }
  expect(canReplacePlanDish(tofu, "TEAM_TYPE2_REFERENCE", "lunch", profile)).toBe(false);
  expect(canReplacePlanDish(tofu, "GENERAL_REFERENCE", "lunch", profile)).toBe(false);
  const sauce = toFood({ ...original, allergenScreening: {
    basis: "image", detected: ["ALLERGEN_FISH"], unresolved: [], unclearIngredients: [],
  } });
  expect(canReplacePlanDish(sauce, "COMBINED_TYPE2", "lunch", profile)).toBe(false);
  const suggested = toFood({ ...original, allergenScreening: {
    basis: "suggested", detected: [], unresolved: [], unclearIngredients: [],
  } });
  expect(chatDishRestrictionReasons(suggested, profile).join(" ")).toContain("chỉ là gợi ý");
});

it("uses the same fish and missing-source safeguards for the planner and chat", () => {
  const recipe = foods.find(food => food.recipeSource === "NHOM_4003_BOILED")!;
  const profile = { ...state.profile, allergies: ["Hải sản"], excludedFoods: [] };
  const base = { ...recipe, type2PlanEligible: true, allergens: [], ingredientsComplete: true };
  const fish = { ...base, name: "Cá hấp" };
  const tomato = { ...base, name: "Cà chua" };
  expect(canReplacePlanDish(tomato, "COMBINED_TYPE2", "lunch", profile)).toBe(true);
  expect(canReplacePlanDish(fish, "COMBINED_TYPE2", "lunch", profile)).toBe(false);
  expect(chatDishRestrictionReasons(fish, profile).join(" ")).toContain("bao gồm cá");
  const unmatched = { ...base, allergenScreening: {
    basis: "unavailable" as const, detected: [], unresolved: [], unclearIngredients: [],
  } };
  expect(canReplacePlanDish(unmatched, "COMBINED_TYPE2", "lunch", profile)).toBe(false);
  expect(chatDishRestrictionReasons(unmatched, profile)).not.toHaveLength(0);
});

it("matches cuts by ingredient group and keeps unrelated Vietnamese words and dairy", () => {
  const dish = (name: string, ingredientGroup: Food["ingredients"][number]["ingredientGroup"]): Food => ({
    ...state.foods[0], name: "Món thử", ingredientsComplete: true,
    ingredients: [{ id: "1", name, ingredientGroup, grams: 100 }],
  });
  for (const term of ["Thịt bò", "thit bo"]) {
    const profile = { ...state.profile, allergies: [], excludedFoods: [term] };
    expect(chatDishRestrictionReasons(dish("Bắp bò", "BEEF"), profile)[0]).toContain(term);
    expect(chatDishRestrictionReasons(dish("Sữa bò tươi", "MILK_DAIRY"), profile)).toEqual([]);
    expect(chatDishRestrictionReasons(dish("Thịt vịt bỏ da", "POULTRY"), profile)).toEqual([]);
    expect(chatDishRestrictionReasons(dish("Thịt bồ câu non", "POULTRY"), profile)).toEqual([]);
  }
  const profile = { ...state.profile, allergies: [], excludedFoods: ["cá"] };
  expect(chatDishRestrictionReasons(dish("Dầu hạt cải", "OIL_FAT"), profile)).toEqual([]);
  expect(chatDishRestrictionReasons(dish("Cá thu", "FISH_SEAFOOD"), profile)[0]).toContain("cá");
});

it("only offers dishes that pass the combined planner's catalog and GI filters", () => {
  const profile = { ...state.profile, allergies: [], excludedFoods: [] };
  const candidates = foods.filter(food => canIncludePlanDish(food, profile));
  expect(candidates).toHaveLength(0);
  for (const code of ["NIN_BULK_HAN_122025", "NIN_BULK_VPF_000398", "NIN_BULK_VPF_000001", "NHOM_4007_BOILED", "NHOM_5015_GI"]) {
    const food = foods.find(row => row.recipeSource === code)!;
    expect(isListedFood(food)).toBe(true);
    expect(canIncludePlanDish(food, profile)).toBe(false);
  }
  const eligible = foods.map(food => ({ ...food, type2PlanEligible: true }));
  expect(eligible.some(food => canIncludePlanDish(food, profile))).toBe(true);
  const withoutBeef = { ...profile, excludedFoods: ["thit bo"] };
  const filtered = eligible.filter(food => canIncludePlanDish(food, withoutBeef));
  expect(filtered.length).toBeGreaterThan(0);
  expect(filtered.every(food => food.nutritionBasis === "NHOM_RECIPE")).toBe(true);
  expect(filtered.some(food => food.ingredients.some(i => /thịt bò/i.test(i.name)))).toBe(false);
});

it("uses backend meal groups for filters and replacements and shows one legacy snack label", () => {
  const base = { ...dishes.find(dish => dish.code === "NHOM_4003_BOILED")!, type2PlanEligible: true };
  const breakfast = toFood({ ...base, id: 9001, role: "COMPOSITE_DISH", nameVi: "Món sáng kiểm thử", mealSlots: ["BREAKFAST"] });
  const main = toFood({ ...base, id: 9002, nameVi: "Món trưa tối kiểm thử", mealSlots: ["LUNCH", "DINNER"] });
  const snack = toFood({ ...base, id: 9003, role: "SNACK", nameVi: "Món phụ kiểm thử", mealSlots: ["MORNING_SNACK", "AFTERNOON_SNACK"] });
  expect(snack.meals).toEqual(["snack"]);
  expect(toFood({ ...base, mealSlots: ["SNACK"] }).meals).toEqual(["snack"]);
  const profile = { ...state.profile, allergies: [], excludedFoods: [] };
  expect(canReplacePlanDish(snack, "COMBINED_TYPE2", "snack", profile)).toBe(true);
  expect(canReplacePlanDish(snack, "COMBINED_TYPE2", "breakfast", profile)).toBe(true);
  const choice = { ...snack, servingRules: { min: 0.5, max: 1.5, step: 0.5 } };
  const item = { id: "1", dishId: snack.id, servingMultiplier: 1, locked: false };
  expect(replacementPortions(choice, { ...item, meal: "breakfast" })).toEqual([0.5, 1]);
  expect(replacementPortions(choice, { ...item, meal: "snack" })).toEqual([0.5, 1, 1.5]);
  expect(canReplacePlanDish(breakfast, "COMBINED_TYPE2", "breakfast", profile)).toBe(true);
  expect(canReplacePlanDish({ ...main, nutritionBasis: "NIN_SOURCE_PORTION" }, "COMBINED_TYPE2", "breakfast", profile)).toBe(false);
  for (const mode of ["COMBINED_TYPE2", "TYPE2_REFERENCE", "TEAM_TYPE2_REFERENCE"] as const) {
    expect(canReplacePlanDish(main, mode, "breakfast", profile)).toBe(false);
    expect(canReplacePlanDish(snack, mode, "lunch", profile)).toBe(false);
    expect(canReplacePlanDish(breakfast, mode, "dinner", profile)).toBe(false);
  }
  state.foods = [breakfast, main, snack];
  library();
  for (const [meal, name] of [["breakfast", breakfast.name], ["lunch", main.name], ["dinner", main.name], ["snack", snack.name]]) {
    fireEvent.change(screen.getByLabelText("Lọc theo bữa"), { target: { value: meal } });
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(within(screen.getByRole("article")).getByRole("button", { name })).toBeVisible();
  }
  expect(within(screen.getByRole("article")).getAllByText("Bữa phụ")).toHaveLength(1);
});
