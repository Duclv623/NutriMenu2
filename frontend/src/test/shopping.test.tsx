import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { ingredientGroups } from "../data/ingredientGroups";
import { createDemoData } from "../data/seed";
import { ShoppingPage } from "../features/shopping/pages/ShoppingPage";
import {
  buildShoppingList,
  changeChecks,
  exportShopping,
  purchaseAmount,
  shoppingKey,
  validDate,
} from "../features/shopping/shoppingList";
import { groupSection, pantryKey } from "../features/shopping/rules";
import { UserDataProvider } from "../store/UserDataProvider";
import type { Ingredient } from "../types";
import { addDays, shoppingDetails } from "../utils";

const day = "2026-12-31";
const fish: Ingredient = {
  id: "45",
  name: "Cá thu",
  grams: 45,
  ingredientGroup: "FISH_SEAFOOD",
};
function fixture() {
  const data = createDemoData();
  const plan = data.plans[0];
  data.foods = [45, 35, 30].map((grams, n) => ({
    ...data.foods[0],
    id: "dish-" + n,
    name: "Cá kho " + n,
    ingredients: [{ ...fish, grams }],
  }));
  data.plans = data.foods.map((food, n) => ({
    ...plan,
    id: "plan-" + n,
    date: addDays(day, n),
    items: [{ ...plan.items[0], dishId: food.id }],
  }));
  return data;
}
const list = (w: ReturnType<typeof fixture>, days = 3) =>
  buildShoppingList(w, day, days, null, false);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("adds before rounding, carries individual checks through overlapping ranges and recipe changes", () => {
  const w = fixture();
  const initial = list(w);
  expect(initial.total).toBe(1);
  expect(initial.groups[0].label).toBe("Cá & hải sản");
  expect(purchaseAmount(initial.groups[0].rows[0])).toBe("≈ 120 g");
  expect(initial.groups[0].rows[0].parts.map((p) => p.amount)).toEqual([
    45, 35, 30,
  ]);
  expect(initial.label).toContain("02/01/2027");
  w.checkedShopping = changeChecks([], list(w, 1).groups[0].rows, true);
  expect(purchaseAmount(list(w).groups[0].rows[0])).toBe("≈ 80 g");
  w.checkedShopping = changeChecks(
    w.checkedShopping,
    list(w).groups[0].rows,
    true,
  );
  expect(list(w).done).toBe(1);
  expect(exportShopping(list(w))).not.toContain("Cá thu");
  w.plans[1].items[0].servingMultiplier = 1.5;
  expect(purchaseAmount(list(w).groups[0].rows[0])).toBe("≈ 60 g");
  w.plans[1].items[0].dishId = w.foods[2].id;
  expect(purchaseAmount(list(w).groups[0].rows[0])).toBe("45 g");
  expect(list(w, 7).missing).toHaveLength(4);
  expect(validDate("2026-02-29")).toBe(false);
});

it("covers all groups, consolidates condiments and keeps oil separate", () => {
  const w = fixture();
  w.foods[0].ingredients = ingredientGroups.map((ingredientGroup, n) => ({
    id: String(n),
    name: ingredientGroup,
    grams: 111,
    ingredientGroup,
  }));
  const result = list(w, 1);
  expect(result.groups).toHaveLength(11);
  for (const code of ingredientGroups) {
    const row = result.groups
      .find((g) => g.section === groupSection[code])!
      .rows.find((r) => r.name === code)!;
    const expected =
      code === "CONDIMENT"
        ? ""
        : ["FRUIT", "LEAFY_VEG", "ROOT_FRUIT_VEG"].includes(code)
          ? "≈ 150 g"
          : "≈ 120 g";
    expect(purchaseAmount(row), code).toBe(expected);
  }
  expect(exportShopping(result)).toContain("☐ CONDIMENT\n");
  expect(exportShopping(result)).toContain("☐ OIL_FAT — ≈ 120 g");
});

it("excludes skipped and completed meals, preserves legacy check IDs until a write", () => {
  const w = fixture();
  w.plans[0].items[0].completed = true;
  w.plans[1].skippedItems = w.plans[1].items;
  w.completedMeals = [w.plans[2].id + ":" + w.plans[2].items[0].id];
  expect(list(w).total).toBe(0);
  const details = shoppingDetails(w.plans[0], w.foods);
  w.checkedShopping = [
    shoppingKey(w.plans[0].id, 1, details.ingredients[0]),
    "plan-2:45",
    "another:1",
  ];
  const all = buildShoppingList(w, day, 3, null, true);
  expect(all.mealCount).toBe(2);
  expect(all.done).toBe(1);
  expect(changeChecks(all.checked, all.groups[0].rows, false)).toEqual([
    "another:1",
  ]);
  expect(w.checkedShopping).toHaveLength(3);
});

it("does not merge cooked, raw, or incompatible units and preserves missing amounts", () => {
  const w = fixture();
  w.foods[0].ingredientBasis = "cooked";
  w.foods[1].ingredients = [
    { ...fish, grams: null, sourceAmountText: "1 quả" },
  ];
  w.foods[1].ingredients.push({
    id: "9",
    name: "Dầu",
    grams: null,
    sourceAmountText: "235 ml",
    ingredientGroup: "OIL_FAT",
  });
  w.foods[2].ingredients.push({ id: "0", name: "Rau", grams: null });
  w.plans[1].items[0].servingMultiplier = 1.5;
  const result = list(w);
  expect(result.groups[0].rows).toHaveLength(3);
  expect(exportShopping(result)).toContain("≈ 2 quả");
  expect(exportShopping(result)).toContain("≈ 360 ml");
  expect(exportShopping(result)).toContain("Cần kiểm tra thêm");
  expect(exportShopping(result)).not.toContain(w.profile.name);
  w.pantry = [{ key: pantryKey(fish), name: fish.name }];
  expect(exportShopping(list(w))).not.toContain("Cá thu");
});

it("uses a guide only with a known portion, keeps alternatives out and marks estimates", () => {
  const w = fixture();
  const food = w.foods[0];
  food.ingredients = [];
  food.ingredientsComplete = false;
  food.cookingIngredients = {
    basis: "image",
    items: [{ name: "Cá thu", amount: "500 g" }],
    additional: [{ name: "Bột", amount: "5 g" }],
  };
  expect(list(w, 1).warnings).toContain(food.name);
  food.cookingIngredients.portionDivisor = 5;
  const summary = list(w, 1);
  expect(summary.warnings).toEqual([]);
  expect(summary.total).toBe(1);
  expect(exportShopping(summary)).toContain("Cá thu (theo nguồn) * — 100 g");
  food.ingredients = [fish];
  expect(list(w, 1).groups[0].rows[0].parts[0].amount).toBe(45);
});

function openDemo(owner: string) {
  sessionStorage.setItem(
    "nutriguide.user",
    JSON.stringify({ id: owner, name: "Demo", demo: true }),
  );
  return render(
    <MemoryRouter initialEntries={["/mua-sam?plan=plan-0"]}>
      <UserDataProvider>
        <ShoppingPage />
      </UserDataProvider>
    </MemoryRouter>,
  );
}
it("shares the same outstanding list without the account, meals or stocked ingredients", async () => {
  const data = fixture();
  data.foods[0].ingredients.push(
    {
      id: "20",
      name: "Trứng gà",
      ingredientGroup: "EGG",
      grams: 75,
      sourceAmountText: "1,5 quả",
    },
    { id: "21", name: "Muối", ingredientGroup: "CONDIMENT", grams: 1 },
    { id: "22", name: "Tiêu", ingredientGroup: "CONDIMENT", grams: 2 },
  );
  const share = vi.fn().mockResolvedValue(undefined);
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { share, clipboard: { writeText } });
  localStorage.setItem("nutriguide.workspace.v1.demo", JSON.stringify(data));
  openDemo("demo");
  fireEvent.click(
    await screen.findByRole("button", { name: "Tôi đã có sẵn Cá thu" }),
  );
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Đã mua tất cả gia vị" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Sao chép" }));
  fireEvent.click(screen.getByRole("button", { name: "Zalo" }));
  const text = writeText.mock.calls[0][0];
  expect(share).toHaveBeenCalledWith({ title: "Danh sách đi chợ", text });
  expect(text).toContain("Trứng gà — ≈ 2 quả");
  expect(text).not.toMatch(/Cá thu|Muối|Tiêu|Cá kho|Minh Anh/);
});
it("opens old links, restores pantry per owner, supports undo and Zalo fallback", async () => {
  const data = fixture();
  for (const key of ["a", "b"])
    localStorage.setItem(
      "nutriguide.workspace.v1." + key,
      JSON.stringify(data),
    );
  const page = openDemo("a");
  fireEvent.click(await screen.findByRole("button", { name: "3 ngày" }));
  expect(
    screen.getByRole("button", { name: "Chi tiết Cá thu" }),
  ).toHaveTextContent("≈ 120 g");
  fireEvent.click(screen.getByRole("button", { name: "Tôi đã có sẵn Cá thu" }));
  expect(screen.getByRole("button", { name: "Zalo" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Hoàn tác" }));
  fireEvent.click(screen.getByRole("button", { name: "Tôi đã có sẵn Cá thu" }));
  page.unmount();
  const restored = openDemo("a");
  fireEvent.click(await screen.findByText("Trong bếp đã có"));
  expect(screen.getByRole("button", { name: "Đã hết" })).toBeEnabled();
  restored.unmount();
  openDemo("b");
  fireEvent.click(await screen.findByRole("button", { name: "Zalo" }));
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByRole("textbox")).toHaveProperty(
    "value",
    expect.stringContaining("Cá thu"),
  );
});
