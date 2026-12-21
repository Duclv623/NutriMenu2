import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { createDemoData } from "../data/seed";
import { FoodLibraryView } from "../features/catalog/pages/FoodLibraryPage";
const state = createDemoData();
state.foods = [
  {
    ...state.foods[0],
    id: "rice",
    name: "Cơm kiểm thử",
    category: "MAIN_STARCH",
    role: "MAIN_STARCH",
    recipeSource: "NIN_BULK_TEST_RICE",
    catalogSelectable: true,
  },
  {
    ...state.foods[1],
    id: "chicken",
    name: "Gà kiểm thử",
    category: "PROTEIN_DISH",
    role: "PROTEIN_DISH",
    recipeSource: "NIN_BULK_TEST_CHICKEN",
    catalogSelectable: true,
  },
].map((food, index) => ({
  ...food,
  nutrition: { ...food.nutrition, energyKcal: index ? 350 : 180 },
}));
vi.mock("../lib/config", () => ({ API_MODE: "api", RAG_ENABLED: true }));
vi.mock("../store/UserDataProvider", () => ({
  useApp: () => ({ userData: state, update: vi.fn(), toast: vi.fn() }),
}));
it("shows Vietnamese categories on filters and cards while filtering the original category values", () => {
  render(
    <MemoryRouter>
      <FoodLibraryView />
    </MemoryRouter>,
  );
  expect(document.body.textContent).not.toMatch(/MAIN_STARCH|PROTEIN_DISH/);
  fireEvent.click(screen.getByRole("button", { name: "Món tinh bột" }));
  expect(screen.getByRole("button", { name: "Cơm kiểm thử" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Gà kiểm thử" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Món giàu đạm" }));
  expect(screen.getByRole("button", { name: "Gà kiểm thử" })).toBeVisible();
});

it("matches Vietnamese dish names regardless of accents and repeated spaces", () => {
  render(
    <MemoryRouter>
      <FoodLibraryView />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText("Tìm tên món ăn"), {
    target: { value: "  com   kiem   thu  " },
  });
  expect(screen.getByRole("button", { name: "Cơm kiểm thử" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Gà kiểm thử" })).not.toBeInTheDocument();
});

it("orders the local catalog by energy in both directions", () => {
  const names = state.foods.map((food) => food.name);
  render(
    <MemoryRouter>
      <FoodLibraryView />
    </MemoryRouter>,
  );
  const sort = screen.getByLabelText("Sắp xếp món");
  const displayed = () =>
    screen.getAllByRole("button", { name: /^(Cơm|Gà) kiểm thử$/ }).map((button) => button.textContent);
  fireEvent.change(sort, { target: { value: "energyKcalDesc" } });
  expect(displayed()).toEqual([...names].reverse());
  fireEvent.change(sort, { target: { value: "energyKcal" } });
  expect(displayed()).toEqual(names);
});
