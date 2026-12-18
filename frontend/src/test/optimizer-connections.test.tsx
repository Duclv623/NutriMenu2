import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { ServiceAdministration } from "../features/admin/pages/ServiceAdministration";
import { OptimizerHistoryTools } from "../features/meals/components/OptimizerHistoryTools";
import { mealPlanService } from "../features/meals/services/mealPlanService";
import { MEAL_PLANS, callService, serviceActions } from "../lib/serviceActions";

vi.mock("../lib/config", () => ({ API_MODE: "api" }));
vi.mock("../store/UserDataProvider", () => ({
  useApp: () => ({ user: { id: "19" }, userData: { foods: [], plans: [] } }),
}));
afterEach(() => { vi.unstubAllGlobals(); });

const templates = "/api/admin/optimizer/admin/optimizer/meal-templates";
const snack = {
  id: 42, mealSlot: "AFTERNOON_SNACK", templateCode: "STANDARD_4_MEALS",
  preferredEnergyShare: { minPct: 7, maxPct: 14 },
  calorieRatioPct: 10, minNetCarbG: 8, maxNetCarbG: 25, maxGl: 8,
  allowCompositeDish: false, reqMainStarch: 0, reqProteinDish: 0,
  reqVeggieDish: 0, reqSoup: 0, reqSnack: 1,
};

async function openEditor() {
  render(<MemoryRouter><ServiceAdministration /></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: "Cấu hình thực đơn" }));
  fireEvent.click(screen.getByRole("button", { name: "Sửa cấu trúc bữa trong mẫu" }));
}

it("loads the selected meal, submits its ten editable fields and retains the saved values", async () => {
  const put = vi.fn((body: object) => Response.json({ ...snack, ...body }));
  const fetch = vi.fn(async (url: string, options: RequestInit) => {
    if (url === "/api/users/me") return Response.json({ data: { role: "ADMIN" } });
    if (url === templates + "?templateCode=STANDARD_4_MEALS") return Response.json([
      { ...snack, id: 18, mealSlot: "BREAKFAST", calorieRatioPct: 30, allowCompositeDish: true, reqSnack: 0,
        preferredEnergyShare: { minPct: 18, maxPct: 30 } },
      snack,
    ]);
    if (url === templates + "/42" && options.method === "PUT") return put(JSON.parse(String(options.body)));
    throw new Error("Unexpected request " + url);
  });
  vi.stubGlobal("fetch", fetch);
  await openEditor();
  const choose = await screen.findByRole("combobox", { name: "Bữa cần sửa" });
  expect(screen.getByText("7–14%")).toBeVisible();
  expect(screen.getByText("18–30%")).toBeVisible();
  const select = (value: string) => fireEvent.change(choose, { target: { value } });
  expect(screen.queryByText("Lưu cấu trúc bữa ăn")).toBeNull();
  select("18");
  expect(screen.getByLabelText("Cho phép món hỗn hợp")).toBeChecked();
  select("42");
  expect(screen.getByLabelText("Cho phép món hỗn hợp")).not.toBeChecked();
  expect(screen.getByLabelText("Số món phụ")).toHaveValue(1);
  expect(screen.getByLabelText("Tỷ lệ năng lượng (%)")).toHaveValue(10);
  fireEvent.change(screen.getByLabelText("GL tối đa"), { target: { value: "8.25" } });
  fireEvent.click(screen.getByRole("button", { name: "Lưu cấu trúc bữa ăn" }));
  expect(await screen.findByText("Đã lưu cấu trúc bữa ăn.")).toBeVisible();
  expect(put).toHaveBeenCalledExactlyOnceWith({
    calorieRatioPct: 10, minNetCarbG: 8, maxNetCarbG: 25, maxGl: 8.25,
    allowCompositeDish: false, reqMainStarch: 0, reqProteinDish: 0,
    reqVeggieDish: 0, reqSoup: 0, reqSnack: 1,
  });
  select("18");
  select("42");
  expect(screen.getByLabelText("GL tối đa")).toHaveValue(8.25);
  const code = screen.getByLabelText("Mã mẫu thực đơn");
  fireEvent.change(code, { target: { value: "OTHER" } });
  expect(screen.queryByRole("button", { name: "Lưu cấu trúc bữa ăn" })).toBeNull();
  fireEvent.change(code, { target: { value: "STANDARD_4_MEALS" } });
  expect(screen.getByLabelText("GL tối đa")).toHaveValue(8.25);
});

it("does not offer default values to save if the template cannot be loaded", async () => {
  vi.stubGlobal("fetch", async (url: string) => url === "/api/users/me"
    ? Response.json({ data: { role: "ADMIN" } })
    : Response.json({ message: "Không tải được mẫu." }, { status: 503 }));
  await openEditor();
  expect(await screen.findByRole("alert")).toHaveTextContent("Không tải được mẫu.");
  expect(screen.queryByText("Lưu cấu trúc bữa ăn")).toBeNull();
});

it("limits recent dishes to 1–90 days and only uses the current user's endpoints", async () => {
  const fetch = vi.fn(async (url: string) => {
    if (url === "/api/meal-plans/analytics?days=7") return Response.json({ completedItemsCount: 0 });
    if (url === "/api/meal-plans/recent-dishes?days=90") return Response.json([73]);
    throw new Error("Unexpected request " + url);
  });
  vi.stubGlobal("fetch", fetch);
  render(<MemoryRouter><OptimizerHistoryTools /></MemoryRouter>);
  await screen.findByText(/Chưa có món đã ăn/);
  const input = screen.getByRole("spinbutton", { name: /Số ngày/ });
  const submit = screen.getByRole("button", { name: "Xem món gần đây" });
  for (const value of ["0", "1.5", "91", "365"]) {
    fireEvent.change(input, { target: { value } });
    expect(input).toBeInvalid();
    fireEvent.click(submit);
  }
  expect(fetch).toHaveBeenCalledTimes(1);
  fireEvent.change(input, { target: { value: "90" } });
  fireEvent.click(submit);
  expect(await screen.findByText("Món #73")).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("uses the personal routes for list, lock and delete and the tools route for item status", async () => {
  const fetch = vi.fn(async (url: string, options: RequestInit) => {
    if (options.method === "DELETE") return new Response(null, { status: 204 });
    if (url === "/api/meal-plans") return Response.json([{ id: "11", version: 4 }]);
    return Response.json({});
  });
  vi.stubGlobal("fetch", fetch);
  const [plan] = await mealPlanService.list();
  await mealPlanService.lock(plan, "25", false);
  await callService("optimizer", "PATCH", MEAL_PLANS + "/{id}/items/{itemId}/status", {
    ids: { id: plan.id, itemId: "25" }, body: { status: "SKIPPED" },
  });
  await mealPlanService.deletePlan(plan.id);
  expect(fetch.mock.calls.map(([url, options]) =>
    [options.method ?? "GET", url, options.body && JSON.parse(String(options.body))])).toEqual([
    ["GET", "/api/meal-plans", undefined],
    ["PATCH", "/api/meal-plans/11/items/25/lock", { baseVersion: 4, locked: false }],
    ["PATCH", "/api/meal-plans/tools/users/me/meal-plans/11/items/25/status", { status: "SKIPPED" }],
    ["DELETE", "/api/meal-plans/11", undefined],
  ]);
  const registered = serviceActions.filter(action => action.service === "optimizer")
    .map(action => action.method + " " + action.path);
  for (const stale of [
    "GET " + MEAL_PLANS, "DELETE " + MEAL_PLANS + "/{id}", "PATCH " + MEAL_PLANS + "/{id}/items/{itemId}/lock",
    "GET " + MEAL_PLANS + "/analytics", "GET " + MEAL_PLANS + "/shopping-list",
    "GET internal/optimizer/users/me/recent-dishes",
  ]) expect(registered).not.toContain(stale);
});
