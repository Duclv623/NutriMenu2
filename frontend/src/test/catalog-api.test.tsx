import { afterEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { FoodLibraryPage } from "../features/catalog/pages/FoodLibraryPage";
import { CatalogReview } from "../features/admin/components/CatalogReview";
import { foodService } from "../features/catalog/services/foodService";
import { createDemoData } from "../data/seed";

const state = createDemoData();
const reload = vi.fn().mockResolvedValue(undefined);
vi.mock("../lib/config", () => ({ API_MODE: "api" }));
vi.mock("../store/UserDataProvider", () => ({
  useApp: () => ({ userData: state, reload, toast: vi.fn(), update: vi.fn() }),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps Vietnamese composition intact and searches only the completed dish name", async () => {
  const search = vi.spyOn(foodService, "search").mockResolvedValue({
    content: [], total: 0, roles: [],
  });
  render(<MemoryRouter><FoodLibraryPage /></MemoryRouter>);
  await screen.findByText("0 kết quả");
  search.mockClear();
  vi.useFakeTimers();
  const input = screen.getByLabelText("Tìm tên món ăn");
  input.focus();
  fireEvent.compositionStart(input);
  fireEvent.change(input, { target: { value: "phơ" } });
  await act(() => vi.advanceTimersByTimeAsync(400));
  expect(input).toHaveValue("phơ");
  expect(search).not.toHaveBeenCalled();
  const dish = "phở bò".normalize("NFD");
  fireEvent.change(input, { target: { value: dish } });
  fireEvent.compositionEnd(input);
  await act(() => vi.advanceTimersByTimeAsync(300));
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(input).toHaveFocus();
  expect(input).toHaveValue(dish);
  expect(search).toHaveBeenCalledTimes(1);
  expect(new URLSearchParams(search.mock.calls[0][0]).get("keyword")).toBe("phở bò");
});

it("keeps the caret in place when a keyboard replaces letters without composition events", async () => {
  const search = vi.spyOn(foodService, "search").mockResolvedValue({
    content: [], total: 0, roles: [],
  });
  render(<MemoryRouter initialEntries={["/mon-an?q=pho+ga"]}><FoodLibraryPage /></MemoryRouter>);
  await screen.findByText("0 kết quả");
  search.mockClear();
  const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Tìm tên món ăn" });
  input.focus();
  for (const value of ["ph ga", "phơ ga", "ph ga", "phở ga"]) {
    const cursor = value.indexOf(" ");
    fireEvent.change(input, { target: { value, selectionStart: cursor, selectionEnd: cursor } });
    expect(input.selectionStart).toBe(cursor);
  }
  await waitFor(() => expect(search).toHaveBeenCalledTimes(1));
  expect(input).toHaveValue("phở ga");
  expect(new URLSearchParams(search.mock.calls[0][0]).get("keyword")).toBe("phở ga");
});

it("uses the server total and sends filters and page changes to the catalog", async () => {
  const search = vi.spyOn(foodService, "search").mockResolvedValue({
    content: [{ ...state.foods[0], name: "Phở thử nghiệm" }],
    total: 25,
    roles: ["MAIN_STARCH"],
  });
  const list = vi.spyOn(foodService, "list");
  render(
    <MemoryRouter>
      <FoodLibraryPage />
    </MemoryRouter>,
  );
  expect(await screen.findByText("25 kết quả")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Trang sau" }));
  const params = () => new URLSearchParams(search.mock.calls.at(-1)?.[0]);
  await waitFor(() => expect(params().get("page")).toBe("1"));
  const input = screen.getByLabelText("Tìm tên món ăn");
  fireEvent.change(input, { target: { value: "ph" } });
  fireEvent.change(input, { target: { value: "phở" } });
  fireEvent.change(screen.getByLabelText("Lọc theo bữa"), {
    target: { value: "breakfast" },
  });
  fireEvent.change(screen.getByLabelText("Sắp xếp món"), {
    target: { value: "energyKcal" },
  });
  await waitFor(() => expect(params().get("keyword")).toBe("phở"));
  expect(params().get("page")).toBe("0");
  expect(params().get("meal")).toBe("breakfast");
  expect(params().get("sort")).toBe("energyKcal");
  fireEvent.change(screen.getByLabelText("Sắp xếp món"), {
    target: { value: "energyKcalDesc" },
  });
  await waitFor(() => expect(params().get("sort")).toBe("energyKcalDesc"));
  expect(params().get("keyword")).toBe("phở");
  expect(params().get("meal")).toBe("breakfast");
  expect(
    search.mock.calls.some(
      ([query]) => new URLSearchParams(query).get("keyword") === "ph",
    ),
  ).toBe(false);
  expect(list).not.toHaveBeenCalled();
});

it("cancels an obsolete page request and recovers after a failed lookup", async () => {
  const search = vi
    .spyOn(foodService, "search")
    .mockImplementationOnce(() => new Promise(() => {}))
    .mockRejectedValueOnce(new Error("Không kết nối được"))
    .mockResolvedValueOnce({ content: [], total: 0, roles: [] });
  render(
    <MemoryRouter>
      <FoodLibraryPage favoritesOnly />
    </MemoryRouter>,
  );
  await waitFor(() => expect(search).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole("button", { name: "Không thích" }));
  expect(await screen.findByText(/Không kết nối được/)).toBeVisible();
  expect(search.mock.calls[0][1].aborted).toBe(true);
  expect(search.mock.calls[1][0]).toContain("preference=dislike");
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(await screen.findByText("0 kết quả")).toBeVisible();
});

it("publishes lookup-only dishes from the admin list without offering unverified type 2 approval", async () => {
  const row = {
    id: 17,
    nameVi: "Món mới",
    catalogUse: "reserve",
    active: true,
    code: "ABC",
    eligibleForType2: false,
  };
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ content: [row], total: 1 }))
    .mockResolvedValueOnce(Response.json({ ...row, catalogUse: "lookup" }))
    .mockResolvedValueOnce(
      Response.json({ content: [{ ...row, catalogUse: "lookup" }], total: 1 }),
    );
  vi.stubGlobal("fetch", fetcher);
  render(<MemoryRouter><CatalogReview /></MemoryRouter>);
  const input = await screen.findByLabelText("Phân loại Món mới");
  expect(input.querySelector('option[value="type2"]')).toBeDisabled();
  fireEvent.change(input, { target: { value: "lookup" } });
  await waitFor(() => expect(reload).toHaveBeenCalled());
  expect(fetcher.mock.calls[1][0]).toBe(
    "/api/admin/catalog/admin/dishes/17/classification",
  );
  expect(fetcher.mock.calls[1][1]).toMatchObject({
    method: "PATCH",
    body: JSON.stringify({ catalogUse: "lookup" }),
  });
  await waitFor(() =>
    expect(screen.getByLabelText("Phân loại Món mới")).toHaveValue("lookup"),
  );
});
