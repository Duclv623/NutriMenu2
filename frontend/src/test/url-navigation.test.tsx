import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createDemoData } from "../data/seed";
import { MealPlannerPage } from "../features/meals/pages/MealPlannerPage";
import { FoodLibraryPage } from "../features/catalog/pages/FoodLibraryPage";
import { foodService } from "../features/catalog/services/foodService";
import { mealPlanService } from "../features/meals/services/mealPlanService";
import { OptimizerHistoryTools } from "../features/meals/components/OptimizerHistoryTools";

vi.mock("../lib/config", () => ({ API_MODE: "api" }));
vi.mock("../store/UserDataProvider", () => ({
  useApp: () => ({ userData: data, chatMealsReady: true, update: vi.fn(), toast: vi.fn() }),
}));
const data = createDemoData();
const dish = { ...data.foods[0], id: "55", name: "Bánh canh cá rô" };
const date = "2026-12-25";
const plan = data.plans[0];
Object.assign(plan, { id: "42", date, planningMode: "COMBINED_TYPE2", dataMode: "api" });
plan.items = [{ ...plan.items[0], dishId: dish.id, id: "25" }];
data.foods = [dish];
const fetchRead = vi.fn(async (path: string, options: RequestInit) => {
  if (path.endsWith("/replacement-options")) return Response.json([]);
  if (options.method && options.method !== "GET") throw new Error("Unexpected write");
  if (path.endsWith("/meal-plans/42")) return Response.json({ actualNetCarbG: 221.3 });
  if (path.endsWith("/calculate-serving?multiplier=2")) return Response.json({ adjustedCookedWeightG: 180 });
  if (path.endsWith("/analytics?days=30")) return Response.json({ completedItemsCount: 0 });
  if (path.endsWith("/recent-dishes?days=14")) return Response.json([55]);
  throw new Error("Unexpected request " + path);
});
beforeEach(() => {
  fetchRead.mockClear();
  vi.stubGlobal("fetch", fetchRead);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Address() {
  const location = useLocation();
  const navigate = useNavigate();
  return <>
    <span data-testid="address">{location.pathname + location.search}</span>
    <button onClick={() => navigate(-1)}>Back</button>
    <button onClick={() => navigate(1)}>Forward</button>
  </>;
}
function visit(path: string, page = <MealPlannerPage />) {
  return render(<MemoryRouter initialEntries={[path]}><Address />{page}</MemoryRouter>);
}
const url = () => screen.getByTestId("address").textContent!;
const query = () => new URL(url(), "http://localhost").searchParams;
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const base = "/thuc-don?date=" + date;

it("preserves the meal date on Back, Forward, direct navigation and close", async () => {
  const page = visit(base);
  click("Chi tiết dinh dưỡng");
  expect(await screen.findByText("221,3 g")).toBeVisible();
  const link = url();
  expect(link).toBe(base + "&nutrition=1");
  click("Back");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(url()).toBe(base);
  click("Forward");
  expect(await screen.findByText("221,3 g")).toBeVisible();
  page.unmount();
  visit(link);
  expect(await screen.findByText("221,3 g")).toBeVisible();
  click("Đóng");
  expect(url()).toBe(base);
  expect(fetchRead).toHaveBeenCalledTimes(3);
});

it("keeps the selected plan and item without replaying any saves", async () => {
  const path = base + "&plan=42";
  const page = visit(path);
  click(dish.name);
  click("Cách chuẩn bị");
  expect(query().get("item")).toBe("25");
  expect(query().get("dishTab")).toBe("steps");
  const link = url();
  page.unmount();
  visit(link);
  expect(screen.getByRole("button", { name: "Cách chuẩn bị" })).toHaveAttribute("aria-pressed", "true");
  click("Đóng");
  expect(url()).toBe(path);
  click("Đổi món / khẩu phần");
  expect(query().get("swap")).toBe("25");
  await waitFor(() => expect(fetchRead).toHaveBeenCalledTimes(1));
  expect(fetchRead.mock.calls[0][0]).toBe("/api/meal-plans/42/replacement-options");
  click("Đóng");
  expect(url()).toBe(path);
});

it("rechecks a linked preview and never applies it on refresh", async () => {
  const choices = [{ dishId: dish.id, itemId: "25", amount: 1, portions: [1, 2], energyByPortion: {} }];
  fetchRead.mockResolvedValueOnce(Response.json(choices)).mockResolvedValueOnce(Response.json(choices));
  const preview = vi.spyOn(mealPlanService, "previewSwap").mockResolvedValue({
    ...plan, solverStatus: "FEASIBLE", validationPassed: true, changeSignature: "only-in-memory",
    summary: { planned: dish.nutrition, byMeal: {}, recorded: null, recordedCount: 0, itemCount: 1 },
    items: [{ ...plan.items[0], servingMultiplier: 2 }],
  });
  const save = vi.spyOn(mealPlanService, "swap");
  const page = visit(base + "&swap=25");
  const amount = await screen.findByRole("combobox", { name: "Khẩu phần" });
  fireEvent.change(amount, { target: { value: "2" } });
  click("Xem trước thay đổi");
  expect(await screen.findByText("Thay đổi dự kiến")).toBeVisible();
  const link = url();
  expect(query().get("preview")).toBe("1");
  expect(query().get("portion")).toBe("2");
  expect(link).not.toContain("only-in-memory");
  page.unmount();
  visit(link);
  expect(await screen.findByText("Thay đổi dự kiến")).toBeVisible();
  expect(preview).toHaveBeenCalledTimes(2);
  expect(save).not.toHaveBeenCalled();
});

it("does not request a preview for a missing item", () => {
  visit(base + "&swap=missing&target=55&portion=2&preview=1");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(fetchRead).not.toHaveBeenCalled();
});

it("restores the creation form without generating a new meal plan", async () => {
  const generate = vi.spyOn(mealPlanService, "generate");
  visit(base + "&create=1&duration=7&start=2026-12-29");
  expect(await screen.findByRole("dialog", { name: "Tạo thực đơn" })).toBeVisible();
  expect(generate).not.toHaveBeenCalled();
  click("Đóng");
  expect(url()).toBe(base);
});

it("restores catalog filters, the selected page and a serving calculation", async () => {
  const search = vi.spyOn(foodService, "search").mockResolvedValue({ content: [dish], total: 40, roles: [] });
  const page = visit("/mon-an?meal=breakfast&page=2&gi=LOW", <FoodLibraryPage />);
  await screen.findByText("40 kết quả");
  const sent = new URLSearchParams(search.mock.calls[0][0]);
  expect(sent.get("page")).toBe("1");
  expect(sent.get("meal")).toBe("breakfast");
  expect(sent.get("gi")).toBe("LOW");
  click(dish.name);
  click("Khẩu phần");
  fireEvent.change(screen.getByRole("spinbutton", { name: /Số khẩu phần/ }), { target: { value: "2" } });
  click("Tính dinh dưỡng theo khẩu phần");
  expect(await screen.findByText("180 g sau chế biến")).toBeVisible();
  const link = url();
  expect(query().get("dish")).toBe("55");
  expect(query().get("multiplier")).toBe("2");
  expect(search).toHaveBeenCalledTimes(1);
  page.unmount();
  visit(link, <FoodLibraryPage />);
  expect(await screen.findByText("180 g sau chế biến")).toBeVisible();
  click("Đóng");
  expect(url()).toBe("/mon-an?meal=breakfast&page=2&gi=LOW");
  fireEvent.change(screen.getByLabelText("Lọc theo bữa"), { target: { value: "lunch" } });
  expect(query().has("page")).toBe(false);
  expect(query().get("meal")).toBe("lunch");
});

it("can open a linked dish outside the loaded catalog page", async () => {
  vi.spyOn(foodService, "search").mockResolvedValue({ content: [], total: 0, roles: [] });
  vi.spyOn(foodService, "get").mockResolvedValue({ ...dish, name: "Anh đào tươi", id: "73" });
  visit("/mon-an?dish=73", <FoodLibraryPage />);
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText("Anh đào tươi")).toBeVisible();
});

it("ignores unsupported serving amounts, filters and page numbers", async () => {
  const search = vi.spyOn(foodService, "search").mockResolvedValue({ content: [dish], total: 1, roles: [] });
  visit("/mon-an?meal=no&role=invalid&gi=unknown&page=-1&dish=55&dishTab=serving&multiplier=99999", <FoodLibraryPage />);
  await screen.findByText("1 kết quả");
  const sent = new URLSearchParams(search.mock.calls[0][0]);
  expect(sent.get("meal")).toBe("all");
  expect(sent.get("role")).toBe("all");
  expect(sent.get("gi")).toBe("all");
  expect(sent.get("page")).toBe("0");
  expect(fetchRead).not.toHaveBeenCalled();
});

it("loads both saved history intervals in one view", async () => {
  visit("/lich-su?days=30&recent=14", <OptimizerHistoryTools />);
  expect(await screen.findByText(dish.name)).toBeVisible();
  expect(screen.getByLabelText("Khoảng thống kê")).toHaveValue("30");
  expect(screen.getByRole("spinbutton")).toHaveValue(14);
  expect(fetchRead).toHaveBeenCalledTimes(2);
});
