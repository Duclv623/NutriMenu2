import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { createDemoData } from "../data/seed";
import { FoodLibraryPage } from "../features/catalog/pages/FoodLibraryPage";

const state = createDemoData();
const sample = state.foods[0];
state.foods = Array.from({ length: 32 }, (_, index) => ({
  ...sample,
  id: `dish-${index}`,
  name: `Món mẫu ${String(index + 1).padStart(2, "0")}`,
}));
vi.mock("../store/UserDataProvider", () => ({
  useApp: () => ({ userData: state, update: vi.fn(), toast: vi.fn() }),
}));
afterEach(() => vi.unstubAllGlobals());

it("fills wide rows and keeps the current result in view when resized", () => {
  vi.stubGlobal("ResizeObserver", undefined);
  render(<MemoryRouter><FoodLibraryPage /></MemoryRouter>);
  const cards = () => screen.getAllByRole("article");
  const grid = cards()[0].parentElement!;
  const resize = (columns: number) => {
    grid.style.gridTemplateColumns = Array(columns).fill("256px").join(" ");
    fireEvent(window, new Event("resize"));
  };
  const next = screen.getByRole("button", { name: "Trang sau" });

  resize(4);
  expect(cards()).toHaveLength(12);
  fireEvent.click(next);
  expect(cards()[0]).toHaveTextContent("Món mẫu 13");

  resize(5);
  expect(cards()).toHaveLength(15);
  expect(screen.getByRole("button", { name: "Món mẫu 13" })).toBeVisible();
  fireEvent.click(next);
  expect(cards()).toHaveLength(15);
  expect(cards()[0]).toHaveTextContent("Món mẫu 16");
  fireEvent.click(next);
  expect(cards()).toHaveLength(2);
  expect(next).toBeDisabled();

  resize(4);
  expect(cards()).toHaveLength(8);
  expect(screen.getByRole("button", { name: "Món mẫu 31" })).toBeVisible();
});
