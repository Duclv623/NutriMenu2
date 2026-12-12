import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { createDemoData } from "../data/seed";
import { FoodLibraryPage } from "../features/catalog/pages/FoodLibraryPage";
import { foodService, toFood, type PersonalRecipe } from "../features/catalog/services/foodService";
import { canIncludePlanDish, canReplacePlanDish } from "../features/meals/services/planDishSelection";
import { UserDataProvider } from "../store/UserDataProvider";

vi.mock("../lib/config", () => ({ API_MODE: "api", RAG_ENABLED: true }));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const path = "/api/foods/tools/users/me/custom-dishes";
const recipe = {
  id: 31, code: "PERSONAL_1", catalogUse: "personal" as const, createdByUserId: 2,
  nameVi: "Ức gà hấp", role: "PROTEIN_DISH", cookingMethod: "STEAMED", recipeServings: 2,
  householdUnitLabel: "1 đĩa", standardServingCookedG: 125, mealSlots: ["LUNCH"], medicalTags: [],
  preparationGuideKind: "personal_recipe", preparationSteps: ["Rửa sạch", "Hấp chín"],
  recipeBreakdown: [{ ingredientId: 7, ingredientNameVi: "Ức gà", rawWeightG: 150, recipeWeightG: 300, mainIngredient: true }],
  energyKcal: 180, netCarbG: 0, proteinG: 35, fatG: 4, fiberG: 0, sodiumMg: 100,
  minServingScaledX2: 2, maxServingScaledX2: 2, stepServingScaledX2: 2,
};

async function openLibrary(foods: Parameters<typeof toFood>[0][] = []) {
  const data = createDemoData();
  const favorites = new Set<number>();
  const writes: { path: string; method: string; data?: PersonalRecipe }[] = [];
  sessionStorage.setItem("nutriguide.user", JSON.stringify({ id: "2", name: "An" }));
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    if (url === "/api/me/profile") return Response.json(data.profile);
    if (url === "/api/foods") return Response.json(foods);
    if (url.startsWith("/api/foods/search?")) {
      const params = new URL(url, "http://localhost").searchParams;
      const preference = params.get("preference");
      const meal = params.get("meal");
      const role = params.get("role");
      const content = foods.filter(food =>
        (preference === "personal" ? food.catalogUse === "personal" :
          preference === "favorite" && favorites.has(food.id)) &&
        (meal === "all" || food.mealSlots.includes(meal!.toUpperCase())) &&
        (role === "all" || food.role === role));
      if (params.get("sort") === "energyKcal") content.sort((a, b) => a.energyKcal! - b.energyKcal!);
      return Response.json({ content, total: content.length, roles: [...new Set(foods.map(f => f.role))] });
    }
    if (url === "/api/foods/preferences") return Response.json({ favorites: [], disliked: [] });
    if (url.startsWith("/api/foods/tools/ingredients?")) {
      return Response.json({ content: [{ id: 7, nameVi: "Ức gà" }] });
    }
    if (url.startsWith(path)) {
      const body = options.body ? JSON.parse(String(options.body)) : undefined;
      writes.push({ path: url, method: options.method!, data: body });
      if (options.method === "DELETE") {
        foods = foods.filter(food => food.id !== recipe.id);
        return new Response(null, { status: 204 });
      }
      const saved = { ...recipe, nameVi: body.nameVi, mealSlots: body.mealSlots, preparationSteps: body.preparationSteps };
      if (!url.endsWith("/preview")) foods = [...foods.filter(food => food.id !== saved.id), saved];
      return Response.json(saved);
    }
    if (url.includes("/dishes/31/favorite")) {
      favorites.add(31);
      return new Response(null, { status: 204 });
    }
    return Response.json([]);
  });
  render(<MemoryRouter initialEntries={["/yeu-thich"]}>
    <UserDataProvider><FoodLibraryPage favoritesOnly /></UserDataProvider>
  </MemoryRouter>);
  click("Công thức của tôi");
  await screen.findByRole("button", { name: "Nhập công thức" });
  return writes;
}

const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const enter = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

it("creates a private recipe with ordered steps and refreshes its per-serving preview", async () => {
  const writes = await openLibrary();
  expect(await screen.findByText("Hãy tạo công thức đầu tiên của bạn")).toBeVisible();
  click("Nhập công thức");
  enter("Tên món", "Ức gà hấp");
  enter("Nhóm món", "PROTEIN_DISH");
  enter("Cách chế biến", "STEAMED");
  enter("Số khẩu phần", "2");
  enter("Đơn vị khẩu phần", "1 đĩa");
  fireEvent.click(screen.getByLabelText("Bữa phụ"));
  fireEvent.click(screen.getByLabelText("Bữa trưa"));
  expect(screen.getByLabelText("Bữa phụ")).not.toBeChecked();
  enter("Nguyên liệu 1", "uc ga");
  fireEvent.click(await screen.findByRole("option", { name: "Ức gà" }));
  enter("Khối lượng nguyên liệu 1 (g)", "300");
  click("Thêm bước");
  enter("Bước 1", "Hấp chín");
  click("Thêm bước");
  enter("Bước 2", "Rửa sạch");
  click("Đưa bước 2 lên");
  click("Xem trước dinh dưỡng");
  expect(await screen.findByText("Dinh dưỡng ước tính mỗi khẩu phần")).toBeVisible();
  expect(writes[0]).toMatchObject({ method: "POST", path: path + "/preview", data: {
    recipeServings: 2, recipeItems: [{ ingredientId: 7, rawWeightG: 300, mainIngredient: true }],
    mealSlots: ["LUNCH"], preparationSteps: ["Rửa sạch", "Hấp chín"],
  } });
  enter("Số khẩu phần", "3");
  expect(screen.queryByText("Dinh dưỡng ước tính mỗi khẩu phần")).toBeNull();
  enter("Số khẩu phần", "2");
  click("Lưu công thức");
  const detail = await screen.findByRole("dialog", { name: "Chi tiết món ăn" });
  expect(writes[1]).toEqual({ ...writes[0], path });
  expect(within(detail).getByText("150 g")).toBeVisible();
  click("Xem cả món");
  expect(within(detail).getByText("300 g")).toBeVisible();
  click("Xem một phần");
  expect(within(detail).queryByText("Thêm vào thực đơn")).toBeNull();
  click("Cách chuẩn bị");
  expect(within(detail).getByText("Hấp chín")).toBeVisible();
  click("Đóng");
  expect(await screen.findByText("180 kcal/phần · 1 nguyên liệu")).toBeVisible();
});

it("edits both legacy snack times as one snack and filters the saved recipe", async () => {
  const writes = await openLibrary([
    { ...recipe, mealSlots: ["MORNING_SNACK", "AFTERNOON_SNACK"] },
    { ...recipe, id: 32, nameVi: "Canh bí đỏ" },
  ]);
  await screen.findByText(recipe.nameVi);
  const filter = screen.getByLabelText("Lọc theo bữa");
  expect(within(filter).getAllByRole("option", { name: /phụ/i })).toHaveLength(1);
  const card = screen.getByText(recipe.nameVi).closest("article")!;
  expect(within(card).getAllByText("Bữa phụ")).toHaveLength(1);
  fireEvent.click(within(card).getByRole("button", { name: "Sửa" }));
  const snack = screen.getByRole("checkbox", { name: "Bữa phụ" });
  expect(snack).toBeChecked();
  expect(screen.getAllByRole("checkbox", { name: /phụ/i })).toHaveLength(1);
  click("Xem trước dinh dưỡng");
  await screen.findByText("Dinh dưỡng ước tính mỗi khẩu phần");
  expect(writes[0].data?.mealSlots).toEqual(["SNACK"]);
  click("Lưu công thức");
  await screen.findByRole("dialog", { name: "Chi tiết món ăn" });
  expect(writes[1]).toMatchObject({ method: "PUT", data: { mealSlots: ["SNACK"] } });
  click("Đóng");
  enter("Lọc theo bữa", "snack");
  await waitFor(() => expect(screen.queryByText("Canh bí đỏ")).toBeNull());
  expect(screen.getByText(recipe.nameVi)).toBeVisible();
  click("Sửa");
  expect(screen.getByLabelText("Bữa phụ")).toBeChecked();
  fireEvent.click(screen.getByLabelText("Bữa trưa"));
  fireEvent.click(screen.getByLabelText("Bữa tối"));
  expect(screen.getByLabelText("Bữa phụ")).not.toBeChecked();
  expect(screen.getByLabelText("Bữa trưa")).toBeChecked();
  expect(screen.getByLabelText("Bữa tối")).toBeChecked();
  fireEvent.click(screen.getByLabelText("Bữa phụ"));
  expect(screen.getByLabelText("Bữa trưa")).not.toBeChecked();
  expect(screen.getByLabelText("Bữa tối")).not.toBeChecked();
});

it("loads only personal dishes, keeps original weights, edits, favorites and confirms deletion", async () => {
  const writes = await openLibrary([recipe, { ...recipe, id: 32, nameVi: "Món chung", catalogUse: "lookup" }]);
  await screen.findByText(recipe.nameVi);
  expect(screen.queryByText("Món chung")).toBeNull();
  enter("Tìm công thức", "uc ga");
  enter("Lọc theo bữa", "dinner");
  await waitFor(() => expect(screen.queryByText(recipe.nameVi)).toBeNull());
  enter("Lọc theo bữa", "lunch");
  await screen.findByText(recipe.nameVi);
  click("Sửa");
  expect(screen.getByLabelText("Khối lượng nguyên liệu 1 (g)")).toHaveValue(300);
  expect(screen.getByLabelText("Nguyên liệu chính")).toBeChecked();
  expect(screen.getByLabelText("Bước 2")).toHaveValue("Hấp chín");
  enter("Tên món", "Gà hấp gừng");
  click("Xóa bước 2");
  click("Lưu công thức");
  await screen.findByRole("dialog", { name: "Chi tiết món ăn" });
  expect(writes[0]).toMatchObject({ method: "PUT", path: path + "/31", data: { preparationSteps: ["Rửa sạch"] } });
  click("Đóng");
  fireEvent.click(await screen.findByRole("button", { name: "Yêu thích Gà hấp gừng" }));
  await screen.findByRole("button", { name: "Bỏ yêu thích Gà hấp gừng" });
  click("Yêu thích");
  expect(await screen.findByText("Gà hấp gừng")).toBeVisible();
  click("Không thích");
  expect(screen.queryByText("Gà hấp gừng")).toBeNull();
  click("Công thức của tôi");
  fireEvent.click(await screen.findByRole("button", { name: "Xóa công thức Gà hấp gừng" }));
  click("Hủy");
  expect(writes).toHaveLength(1);
  click("Xóa công thức Gà hấp gừng");
  click("Xác nhận xóa");
  expect(await screen.findByText("Hãy tạo công thức đầu tiên của bạn")).toBeVisible();
  expect(writes[1]).toMatchObject({ method: "DELETE", path: path + "/31" });
});

it("keeps a draft on failure, checks duplicate rows and blocks double submission", async () => {
  await openLibrary([recipe]);
  await screen.findByText(recipe.nameVi);
  click("Sửa");
  click("Thêm nguyên liệu");
  enter("Nguyên liệu 2", "ga");
  fireEvent.click(await screen.findByRole("option", { name: "Ức gà" }));
  enter("Khối lượng nguyên liệu 2 (g)", "30");
  click("Lưu công thức");
  expect(await screen.findByRole("alert")).toHaveTextContent("bị trùng");
  click("Xóa nguyên liệu 2");
  const save = vi.spyOn(foodService, "saveRecipe").mockRejectedValueOnce(new Error("Mất kết nối"));
  click("Lưu công thức");
  expect(screen.getByRole("button", { name: "Lưu công thức" })).toBeDisabled();
  click("Lưu công thức");
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Mất kết nối"));
  expect(save).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("Tên món")).toHaveValue(recipe.nameVi);
  click("Xóa nguyên liệu 1");
  click("Lưu công thức");
  expect(await screen.findByRole("alert")).toHaveTextContent("ít nhất một nguyên liệu");
});

it("discards a late preview when the ingredient amounts have changed", async () => {
  await openLibrary([recipe]);
  await screen.findByText(recipe.nameVi);
  click("Sửa");
  let complete!: (value: typeof recipe) => void;
  vi.spyOn(foodService, "previewRecipe").mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
  click("Xem trước dinh dưỡng");
  enter("Khối lượng nguyên liệu 1 (g)", "400");
  complete(recipe);
  await waitFor(() => expect(screen.getByRole("button", { name: "Lưu công thức" })).toBeEnabled());
  expect(screen.queryByText("Dinh dưỡng ước tính mỗi khẩu phần")).toBeNull();
});

it("sorts by calories and filters the recipe list by category", async () => {
  await openLibrary([
    recipe,
    { ...recipe, id: 33, nameVi: "Canh bí đỏ", role: "SOUP", energyKcal: 120.4 },
    { ...recipe, id: 34, nameVi: "Bò kho", energyKcal: 320 },
  ]);
  await screen.findByText("Canh bí đỏ");
  enter("Sắp xếp món", "energyKcal");
  await waitFor(() => expect(screen.getAllByRole("heading", { level: 2 }).map(h => h.textContent))
    .toEqual(["Canh bí đỏ", recipe.nameVi, "Bò kho"]));
  click("Canh, súp");
  await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(1));
  expect(screen.getByText("120,4 kcal/phần · 1 nguyên liệu")).toBeVisible();
  enter("Tìm công thức", "bi do");
  expect(screen.getByText("Canh bí đỏ")).toBeVisible();
});

it("edits legacy one-serving recipes without copying generated instructions", async () => {
  await openLibrary([{
    ...recipe, recipeServings: undefined, preparationGuideKind: "method_based",
    recipeBreakdown: [{ ingredientId: 7, ingredientNameVi: "Ức gà", rawWeightG: 125.5, isMainIngredient: true }],
  }]);
  await screen.findByText(recipe.nameVi);
  click("Sửa");
  expect(screen.getByLabelText("Số khẩu phần")).toHaveValue(1);
  expect(screen.getByLabelText("Khối lượng nguyên liệu 1 (g)")).toHaveValue(125.5);
  expect(screen.queryByLabelText("Bước 1")).toBeNull();
  click("Xem trước dinh dưỡng");
  await screen.findByText("Dinh dưỡng ước tính mỗi khẩu phần");
  enter("Cách chế biến", "BOILED");
  expect(screen.queryByText("Dinh dưỡng ước tính mỗi khẩu phần")).toBeNull();
  enter("Số khẩu phần", "50");
  enter("Khối lượng nguyên liệu 1 (g)", "0.1");
  click("Lưu công thức");
  expect(await screen.findByRole("alert")).toHaveTextContent("Hãy kiểm tra số gam và số khẩu phần");
});

it("excludes personal recipes from the planner even in fallback mode", () => {
  const food = toFood(recipe);
  const profile = { ...createDemoData().profile, allergies: [], excludedFoods: [] };
  expect(canIncludePlanDish(food, profile)).toBe(false);
  expect(canReplacePlanDish(food, undefined, "lunch", profile)).toBe(false);
});
