import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { CatalogReview } from "../features/admin/components/CatalogReview";
import { ServiceAdministration } from "../features/admin/pages/ServiceAdministration";
import { ComparisonResult, ServingResult } from "../features/catalog/components/CatalogTools";

const reload = vi.fn().mockResolvedValue(undefined);
vi.mock("../lib/config", () => ({ API_MODE: "api" }));
vi.mock("../store/UserDataProvider", () => ({
  useApp: () => ({ user: { id: "7" }, userData: { foods: [], plans: [] }, reload, toast: vi.fn() }),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const base = "/api/admin/catalog/admin/";
const dish = {
  id: 12, nameVi: "Cơm trắng", code: "NM_ST_001", catalogUse: "estimate", recipeLocked: true,
  active: true, supportsEstimates: true, eligibleForType2: false, role: "MAIN_STARCH",
  cookingMethod: "BOILED", householdUnitLabel: "1 bát", mealSlots: ["LUNCH", "DINNER"],
  minServingScaledX2: 1, maxServingScaledX2: 3, stepServingScaledX2: 1,
  preparationGuideKind: "catalog_recipe", preparationSteps: ["Vo gạo.", "Nấu chín."],
  recipeBreakdown: [{ ingredientId: 9, ingredientNameVi: "Gạo tẻ", rawWeightG: 65.25, mainIngredient: true }],
};
const copy = { ...dish, id: 17, code: "COM_17", nameVi: "Cơm mới", recipeLocked: false, catalogUse: "lookup" };

function openCatalog(source = dish) {
  const save = vi.fn();
  vi.stubGlobal("fetch", vi.fn(async (url: string, options: RequestInit) => {
    if (url.startsWith(base + "dishes?")) return Response.json({ content: [dish, copy], total: 2 });
    if (url.startsWith("/api/foods/tools/ingredients?")) return Response.json({ content: [] });
    if (options.method === "POST" || options.method === "PUT") {
      save(options.method, url, JSON.parse(String(options.body)));
      return Response.json(copy);
    }
    if (url === base + "dishes/12") return Response.json(source);
    if (url === base + "dishes/17") return Response.json(copy);
    throw new Error(url);
  }));
  render(<MemoryRouter><CatalogReview /></MemoryRouter>);
  return save;
}

it("copies a locked recipe only after a new code is supplied and submits per-serving quantities", async () => {
  const save = openCatalog();
  const source = within(await screen.findByRole("row", { name: /Cơm trắng/ }));
  expect(source.queryByRole("button", { name: "Sửa" })).toBeNull();
  expect(source.getByRole("button", { name: "Tạm tắt" })).toBeEnabled();
  fireEvent.click(source.getByRole("button", { name: "Sao chép" }));
  const code = await screen.findByLabelText("Mã món");
  expect(code).toBeRequired();
  expect(code).toHaveValue("");
  expect(screen.getByLabelText("Nguyên liệu 1")).toHaveDisplayValue("Gạo tẻ");
  expect(screen.getByLabelText("Nguyên liệu chính")).toBeChecked();
  expect(screen.getByLabelText("Khẩu phần tối thiểu")).toHaveValue(0.5);
  expect(screen.getByLabelText("Khối lượng sống (g)")).toHaveValue(65.25);
  expect(save).not.toHaveBeenCalled();
  fireEvent.change(code, { target: { value: "COM_18" } });
  fireEvent.change(screen.getByLabelText("Khối lượng sống (g)"), { target: { value: "75.25" } });
  fireEvent.click(screen.getByRole("button", { name: "Lưu bản sao" }));
  await waitFor(() => expect(save).toHaveBeenCalledExactlyOnceWith("POST", base + "dishes", {
    code: "COM_18", nameVi: "Cơm trắng (bản sao)", dishRole: "MAIN_STARCH", cookingMethod: "BOILED",
    householdUnitLabel: "1 bát", minServingScaledX2: 1, maxServingScaledX2: 3, stepServingScaledX2: 1,
    mealSlots: ["LUNCH", "DINNER"], preparationSteps: ["Vo gạo.", "Nấu chín."],
    recipeItems: [{ ingredientId: 9, rawWeightG: 75.25, isMainIngredient: true }],
  }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("asks for a valid meal when copying a three-meal workbook dish", async () => {
  const save = openCatalog({ ...dish, mealSlots: ["BREAKFAST", "LUNCH", "DINNER"] });
  const source = within(await screen.findByRole("row", { name: /Cơm trắng/ }));
  fireEvent.click(source.getByRole("button", { name: "Sao chép" }));
  expect(await screen.findByText(/Hãy chọn lại một bữa/)).toBeVisible();
  expect(screen.getByLabelText("Bữa sáng")).not.toBeChecked();
  fireEvent.change(screen.getByLabelText("Mã món"), { target: { value: "COM_MOI" } });
  fireEvent.click(screen.getByRole("button", { name: "Lưu bản sao" }));
  expect(await screen.findByText(/Cần nhập bữa phù hợp/)).toBeVisible();
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText("Bữa sáng"));
  fireEvent.click(screen.getByRole("button", { name: "Lưu bản sao" }));
  await waitFor(() => expect(save).toHaveBeenCalledExactlyOnceWith("POST", base + "dishes",
    expect.objectContaining({ mealSlots: ["BREAKFAST"] })));
});

it("edits only the selected copy, with its id fixed", async () => {
  const save = openCatalog();
  fireEvent.click(await screen.findByRole("button", { name: "Sửa" }));
  expect(await screen.findByLabelText("Mã món")).toHaveValue("COM_17");
  expect(screen.queryByLabelText("ID món")).toBeNull();
  fireEvent.change(screen.getByLabelText("Tên món"), { target: { value: "Cơm tẻ" } });
  fireEvent.click(screen.getByRole("button", { name: "Lưu công thức" }));
  await waitFor(() => expect(save).toHaveBeenCalledExactlyOnceWith("PUT", base + "dishes/17",
    expect.objectContaining({ code: "COM_17", nameVi: "Cơm tẻ" })));
});

it("hides edit and delete on source ingredients and preloads editable rows", async () => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url === "/api/users/me") return Response.json({ data: { role: "ADMIN" } });
    if (url.startsWith(base + "ingredients?")) return Response.json({ content: [
      { id: 1, vfcCode: "N1", nameVi: "Gạo tẻ", sourceLocked: true },
      { id: 2, vfcCode: "N2", nameVi: "Gạo lứt", caloriesPer100g: 300, sourceLocked: false },
    ], last: true });
    throw new Error(url);
  }));
  render(<MemoryRouter><ServiceAdministration /></MemoryRouter>);
  const editor = await screen.findByRole("region", { name: "Tìm nguyên liệu" });
  fireEvent.click(within(editor).getByRole("button", { name: "Tìm nguyên liệu" }));
  const source = within(await screen.findByRole("row", { name: /Gạo tẻ/ }));
  expect(source.getByText(/Chỉ đọc/)).toBeVisible();
  expect(source.queryByRole("button", { name: "Sửa" })).toBeNull();
  expect(source.queryByRole("button", { name: "Xóa" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Sửa" }));
  expect(screen.getByLabelText("Năng lượng (kcal)")).toHaveValue(300);
  expect(screen.queryByLabelText("ID bản ghi")).toBeNull();
});

it("uses the energy field of each tool", () => {
  render(<>
    <ComparisonResult value={{ dish1: { ...dish, energyKcal: 219 }, dish2: { ...copy, energyKcal: 321 } }} />
    <ServingResult value={{ caloriesKcal: 120 }} />
  </>);
  for (const kcal of [219, 321, 120]) expect(screen.getByText(kcal + " kcal")).toBeVisible();
});
