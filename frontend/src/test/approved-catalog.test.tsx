import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { createDemoData } from "../data/seed";
import { FoodLibraryPage } from "../features/catalog/pages/FoodLibraryPage";
import { toFood } from "../features/catalog/services/foodService";
import { groupCatalogFoods, isListedFood } from "../features/catalog/utils/catalogSelection";
import { canReplacePlanDish } from "../features/meals/services/planDishSelection";

const state = createDemoData();
vi.mock("../lib/config", () => ({ API_MODE: "api", RAG_ENABLED: true }));
vi.mock("../store/UserDataProvider", () => ({ useApp: () => ({ userData: state, update: vi.fn(), toast: vi.fn() }) }));

const read = (file: string) => JSON.parse(readFileSync(resolve("../BackendNutriMenu/foodcatalogservice/src/main/resources/catalog", file), "utf8"));
const approved: { type2: string[]; lookup: string[] } = read("approved-dishes.json");
type RecordName = { code: string; nameVi?: string; name?: string; role: string };
const records: RecordName[] = [...read("nin-dishes.json"), ...read("team-recipes.json").dishes];
const foods = records.map((row, index) => toFood({
  id: index + 1, code: row.code, nameVi: (row.nameVi ?? row.name)!, role: row.role,
  catalogUse: approved.type2.includes(row.code) ? "type2" : approved.lookup.includes(row.code) ? "lookup" : "reserve",
  nutritionBasis: row.code.startsWith("NHOM_") ? "NHOM_RECIPE" : "NIN_SOURCE_PORTION",
  nutritionQualityJson: JSON.stringify({ type2ReferenceEligible: approved.type2.includes(row.code) }),
  householdUnitLabel: "phần theo nguồn", standardServingCookedG: null, mealSlots: ["LUNCH"],
  medicalTags: [], recipeBreakdown: [], preparationSteps: [], minServingScaledX2: 1, stepServingScaledX2: 1, maxServingScaledX2: 2,
  energyKcal: index + 1, netCarbG: null, proteinG: null, fatG: null, fiberG: null, sodiumMg: null,
}));
const library = () => render(<MemoryRouter><FoodLibraryPage /></MemoryRouter>);

it("lists 326 public names while retaining IDs for all 1144 records and distinguishing personal recipes", () => {
  const publicFoods = foods.filter(isListedFood);
  expect(publicFoods).toHaveLength(352);
  expect(foods.filter(food => !isListedFood(food))).toHaveLength(792);
  expect(groupCatalogFoods(publicFoods.filter(food => food.catalogUse === "type2"))).toHaveLength(251);
  expect(groupCatalogFoods(publicFoods.filter(food => food.catalogUse === "lookup"))).toHaveLength(75);
  state.foods = [...foods];
  library();
  expect(screen.getByText("326 kết quả")).toBeVisible();
  expect(screen.getByText("Trang 1 / 28")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
  expect(screen.getByText("Trang 2 / 28")).toBeVisible();
  const publicFood = publicFoods[0];
  const personal = { ...publicFood, id: "personal", catalogUse: undefined };
  expect(groupCatalogFoods([publicFood, personal])).toHaveLength(2);
});

it("opens every approved version by ID and groups only the versions surviving the filters", () => {
  const variants = foods.filter(food => food.name === "Bún riêu cua" && isListedFood(food));
  expect(variants).toHaveLength(3);
  state.foods = foods.map(food => food.id === variants[1].id ? { ...food, meals: ["dinner"] } : food);
  library();
  fireEvent.change(screen.getByLabelText("Tìm tên món ăn"), { target: { value: "bun rieu cua" } });
  expect(screen.getByText("1 kết quả")).toBeVisible();
  expect(screen.getByText("Chỉ tra cứu")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Bún riêu cua" }));
  const dialog = within(screen.getByRole("dialog"));
  const selector = dialog.getByLabelText("Phiên bản món ăn");
  for (const food of variants) {
    expect(dialog.getByRole("option", { name: new RegExp(food.recipeSource!) })).toHaveValue(food.id);
    fireEvent.change(selector, { target: { value: food.id } });
    expect(selector).toHaveValue(food.id);
    expect(dialog.getByText(String(food.nutrition.energyKcal), { exact: false })).toBeTruthy();
  }
  fireEvent.click(dialog.getByRole("button", { name: "Đóng" }));
  fireEvent.change(screen.getByLabelText("Lọc theo bữa"), { target: { value: "dinner" } });
  expect(screen.queryByText("3 phiên bản")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Bún riêu cua" }));
  expect(screen.queryByLabelText("Phiên bản món ăn")).toBeNull();
});

it("keeps reserve variants out of favorites and restricts type 2 changes by catalog use and allergy", () => {
  const selected = foods.find(food => food.recipeSource === "NHOM_4003_BOILED")!;
  const reserved = foods.find(food => food.recipeSource === "NIN_BULK_VPF_000063")!;
  state.foods = [reserved, selected];
  state.favorites = [reserved.id, selected.id];
  render(<MemoryRouter><FoodLibraryPage favoritesOnly /></MemoryRouter>);
  expect(screen.getByText("1 kết quả")).toBeVisible();
  expect(screen.queryByText("2 phiên bản")).toBeNull();
  const profile = { ...state.profile, allergies: [], excludedFoods: [] };
  const allowed = foods.filter(food => canReplacePlanDish(food, "COMBINED_TYPE2", "lunch", profile));
  expect(new Set(allowed.map(food => food.recipeSource))).toEqual(new Set(approved.type2));
  const allergy = { ...profile, allergies: ["Cá"] };
  const recipe = { ...selected, ingredientsComplete: true };
  expect(canReplacePlanDish(recipe, "COMBINED_TYPE2", "lunch", allergy)).toBe(true);
  expect(canReplacePlanDish({ ...recipe, allergens: ["ALLERGEN_FISH"] }, "COMBINED_TYPE2", "lunch", allergy)).toBe(false);
  expect(canReplacePlanDish({ ...recipe, nutritionBasis: "NIN_SOURCE_PORTION" }, "COMBINED_TYPE2", "lunch", allergy)).toBe(false);
});
