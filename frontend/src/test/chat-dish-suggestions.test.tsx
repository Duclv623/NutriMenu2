import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { createDemoData } from "../data/seed";
import { ChatDishSuggestions } from "../features/chatbot/components/ChatDishSuggestions";
import { FoodDetail } from "../features/catalog/components/FoodDetail";
import { mealPlanService } from "../features/meals/services/mealPlanService";
import {
  rankedReplacements,
  replacementFoods,
} from "../features/meals/services/mealChangeOptions";
import { useApp } from "../store/UserDataProvider";

vi.mock("../lib/config", () => ({ API_MODE: "api" }));
vi.mock("../store/UserDataProvider", () => ({ useApp: vi.fn() }));
vi.mock("../features/meals/services/mealPlanService", () => ({
  mealPlanService: { previewSwap: vi.fn(), swap: vi.fn() },
}));

afterEach(() => vi.unstubAllGlobals());

function setup(query = false) {
  const data = createDemoData();
  data.profile = {
    ...data.profile,
    allergies: [],
    excludedFoods: [],
    confirmed: true,
    version: 1,
  };
  const base = data.foods[0];
  const duck = {
    ...base,
    id: "duck",
    name: "Thịt vịt om cà chua",
    role: "PROTEIN_DISH",
    meals: ["lunch" as const],
    ingredients: [{ id: "vit", name: "Thịt vịt", grams: 100 }],
    ingredientsComplete: true,
  };
  const chicken = {
    ...duck,
    id: "chicken",
    name: "Gà luộc lá chanh",
    ingredients: [{ id: "ga", name: "Thịt gà", grams: 100 }],
  };
  const chicken2 = { ...chicken, id: "chicken2", name: "Gà kho gừng" };
  const fish = {
    ...duck,
    id: "fish",
    name: "Cá hấp",
    allergens: ["ALLERGEN_FISH"],
    ingredients: [{ id: "ca", name: "Cá", grams: 100 }],
  };
  const wrongRole = {
    ...chicken,
    id: "starch",
    name: "Cơm gà",
    role: "MAIN_STARCH",
  };
  data.foods = [duck, chicken, chicken2, fish, wrongRole];
  const item = {
    id: "lunch",
    dishId: duck.id,
    name: duck.name,
    meal: "lunch" as const,
    servingMultiplier: 1,
    locked: false,
  };
  const plan = {
    ...data.plans[0],
    id: "plan",
    dataMode: "api" as const,
    summary: { planned: { ...duck.nutrition, energyKcal: 1732 }, recorded: null, byMeal: {}, itemCount: 1, recordedCount: 0 },
    profileVersion: 1,
    version: 1,
    items: [item],
  };
  data.plans = [plan];
  vi.stubGlobal("fetch", vi.fn(async () => Response.json([{
    itemId: item.id, dishId: chicken.id, amount: 1, portions: [1], nutrition: chicken.nutrition,
  }])));
  const editor = {
    planId: plan.id,
    baseVersion: 1,
    itemIds: [item.id],
    instruction: "Đổi vịt sang gà",
    replaceDish: true,
    preferredTerms: ["gà"],
    excludedTerms: ["vịt"],
  };
  const onSaved = vi.fn(),
    onPrepare = vi.fn(),
    onFood = vi.fn(),
    onBusy = vi.fn();
  vi.mocked(useApp).mockReturnValue({
    userData: data,
    update: vi.fn((mutate) => Object.assign(data, mutate(data))),
    toast: vi.fn(),
  } as unknown as ReturnType<typeof useApp>);
  const props = {
    plan,
    editor: query ? undefined : editor,
    query: query ? { terms: ["gà"] } : undefined,
    busy: false,
    onSaved,
    onPrepare,
    onFood,
    onBusy,
    onSelectPlan: vi.fn(),
    onEditor: vi.fn(),
  };
  return {
    data,
    plan,
    item,
    chicken,
    fish,
    editor,
    props,
    onSaved,
    onPrepare,
    onFood,
    onBusy,
  };
}

it("offers live catalog dishes matching the ingredient and allows details and an explicit target choice", async () => {
  const { props, chicken, onFood, onPrepare, item } = setup(true);
  render(
    <MemoryRouter>
      <ChatDishSuggestions {...props} />
    </MemoryRouter>,
  );
  expect(screen.queryByText("Cá hấp")).not.toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", {
    name: `Áp dụng ${chicken.name} vào thực đơn`,
  })).toBeEnabled());
  fireEvent.click(
    screen.getByRole("button", { name: `Xem món ${chicken.name}` }),
  );
  expect(onFood).toHaveBeenCalledWith(chicken);
  fireEvent.click(
    screen.getByRole("button", {
      name: `Áp dụng ${chicken.name} vào thực đơn`,
    }),
  );
  expect(mealPlanService.swap).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "Bữa trưa · Thịt vịt om cà chua" }),
  );
  expect(onPrepare).toHaveBeenCalledWith(item, chicken);
});

it("keeps restricted catalog matches viewable and explains why applying is disabled", () => {
  const { props, data, chicken, onFood, onPrepare } = setup(true);
  const view = render(
    <MemoryRouter>
      <ChatDishSuggestions
        {...props}
        query={{ terms: ["nguyên liệu chưa có"] }}
      />
    </MemoryRouter>,
  );
  expect(
    screen.getByText(/Danh mục hiện tại chưa có món khớp với từ khóa này/),
  ).toBeVisible();
  data.profile.excludedFoods = ["gà"];
  view.rerender(
    <MemoryRouter>
      <ChatDishSuggestions {...props} />
    </MemoryRouter>,
  );
  const reason = screen.getByRole("list", {
    name: `Lý do chưa thể áp dụng ${chicken.name}`,
  });
  expect(reason).toHaveTextContent(
    "Có món hoặc nguyên liệu bạn đã chọn tránh: gà.",
  );
  const viewDish = screen.getByRole("button", {
    name: `Xem món ${chicken.name}`,
  });
  expect(viewDish).toBeEnabled();
  expect(
    screen.getByRole("button", {
      name: `Áp dụng ${chicken.name} vào thực đơn`,
    }),
  ).toBeDisabled();
  fireEvent.click(viewDish);
  expect(onFood).toHaveBeenCalledWith(chicken);
  expect(onPrepare).not.toHaveBeenCalled();
  expect(mealPlanService.swap).not.toHaveBeenCalled();
});

it("shows all six tofu matches as lookup-only when ingredient data cannot resolve saved allergies", () => {
  const { props, data, chicken } = setup(true);
  data.profile.allergies = ["Trứng"];
  data.foods = Array.from({ length: 6 }, (_, i) => ({
    ...chicken,
    id: `tofu-${i}`,
    name: `Đậu phụ món ${i + 1}`,
    allergens: ["ALLERGEN_SOY"],
    ingredients: [{ id: "tofu", name: "Đậu phụ", grams: 100 }],
    ingredientsComplete: false,
  }));
  render(
    <MemoryRouter>
      <ChatDishSuggestions {...props} query={{ terms: ["đậu phụ"] }} />
    </MemoryRouter>,
  );
  expect(screen.getByText(/6 món khớp với “đậu phụ”/)).toBeVisible();
  expect(
    screen.getAllByRole("button", { name: /Xem món Đậu phụ/ }),
  ).toHaveLength(3);
  fireEvent.click(screen.getByRole("button", { name: "Xem thêm món (3)" }));
  expect(
    screen.getAllByRole("button", { name: /Xem món Đậu phụ/ }),
  ).toHaveLength(6);
  for (const button of screen.getAllByRole("button", {
    name: /Áp dụng Đậu phụ/,
  }))
    expect(button).toBeDisabled();
  const reasons = screen.getByRole("list", {
    name: "Lý do chưa thể áp dụng Đậu phụ món 1",
  });
  expect(reasons).toHaveTextContent("Dữ liệu thành phần chưa đầy đủ");
  expect(reasons).not.toHaveTextContent("Có dị nguyên đã khai");
});

it("allows viewing salmon with a seafood restriction while blocking chat and detail application", () => {
  const { props, data, fish, onFood } = setup(true);
  const salmon = { ...fish, name: "Cá hồi hấp gừng" };
  data.profile.allergies = ["Hải sản"];
  data.foods = [salmon];
  const view = render(
    <MemoryRouter>
      <ChatDishSuggestions
        {...props}
        plan={undefined}
        query={{ terms: ["cá hồi"] }}
      />
    </MemoryRouter>,
  );
  expect(
    screen.getByText(
      "Hồ sơ ghi dị ứng hải sản; chưa làm rõ có bao gồm cá hay không.",
    ),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: `Áp dụng ${salmon.name} vào thực đơn` }),
  ).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: `Xem món ${salmon.name}` }),
  );
  expect(onFood).toHaveBeenCalledWith(salmon);
  view.unmount();
  render(
    <MemoryRouter>
      <FoodDetail food={salmon} onClose={vi.fn()} />
    </MemoryRouter>,
  );
  const dialog = screen.getByRole("dialog", { name: "Chi tiết món ăn" });
  expect(
    within(dialog).getByText(/Chỉ tra cứu; chưa thể áp dụng/),
  ).toBeVisible();
  expect(
    within(dialog).queryByRole("button", { name: "Thêm vào thực đơn" }),
  ).not.toBeInTheDocument();
});

it("filters replacements by role, ingredient, completeness and the user's allergy", () => {
  const { data, plan, item, editor, chicken, fish } = setup();
  expect(
    replacementFoods(data.foods, data.profile, plan, item, editor).map(
      (food) => food.id,
    ),
  ).toEqual(["chicken", "chicken2"]);
  data.profile.allergies = ["Cá"];
  expect(
    replacementFoods(data.foods, data.profile, plan, item, {
      preferredTerms: ["cá"],
    }),
  ).toEqual([]);
  expect(
    replacementFoods(
      [{ ...chicken, ingredientsComplete: false }],
      data.profile,
      plan,
      item,
      editor,
    ),
  ).toEqual([]);
  expect(
    replacementFoods([fish], data.profile, plan, item, {
      preferredTerms: ["cà"],
    }),
  ).toEqual([]);
  data.profile.allergies = ["Hải sản"];
  expect(
    replacementFoods(data.foods, data.profile, plan, item, {
      preferredTerms: ["cá"],
    }),
  ).toEqual([]);
});

it("ranks a valid portion and preserves quantity and nutrient constraints", () => {
  const { data, plan, item, editor } = setup();
  const results = rankedReplacements(data.foods, data.profile, plan, item, {
    ...editor,
    requestedServings: 0.5,
    nutrientDirections: { fatG: -1 },
  });
  expect(results.length).toBeGreaterThan(0);
  expect(
    results.every(
      (result) =>
        result.amount === 0.5 &&
        result.nutrition.fatG! < data.foods[0].nutrition.fatG!,
    ),
  ).toBe(true);
});

it("previews without writing, then passes the server signature to apply and records the saved plan", async () => {
  const { props, plan, chicken, item, editor, onSaved } = setup();
  const next = {
    ...plan,
    validationPassed: true,
    solverStatus: "FEASIBLE" as const,
    changeSignature: "checked-signature",
    summary: { ...plan.summary, planned: { ...chicken.nutrition, energyKcal: 1649 } },
    items: [{ ...item, dishId: chicken.id, name: chicken.name }],
  };
  vi.mocked(mealPlanService.previewSwap).mockResolvedValueOnce(next);
  vi.mocked(mealPlanService.swap).mockResolvedValueOnce({
    ...next,
    version: 2,
  });
  render(
    <MemoryRouter>
      <ChatDishSuggestions {...props} />
    </MemoryRouter>,
  );
  fireEvent.click(
    await screen.findByRole("button", { name: `Xem trước ${chicken.name}` }),
  );
  const preview = await screen.findByLabelText("Xem trước đổi món");
  expect(within(preview).getByText("Chất béo cả ngày")).toBeVisible();
  expect(preview).toHaveTextContent("1.732 → 1.649 kcal");
  expect(mealPlanService.swap).not.toHaveBeenCalled();
  fireEvent.click(
    within(preview).getByRole("button", { name: "Áp dụng vào thực đơn" }),
  );
  await waitFor(() =>
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ version: 2 }),
      item.id,
    ),
  );
  expect(mealPlanService.swap).toHaveBeenCalledWith(
    plan,
    item.id,
    chicken.id,
    1,
    "checked-signature",
    expect.objectContaining({
      preferredTerms: editor.preferredTerms,
      excludedTerms: editor.excludedTerms,
    }),
  );
});

it("does not expose an apply action after the preview is rejected", async () => {
  const { props, chicken } = setup();
  vi.mocked(mealPlanService.previewSwap).mockRejectedValueOnce(
    new Error("Không đáp ứng mục tiêu dinh dưỡng"),
  );
  render(
    <MemoryRouter>
      <ChatDishSuggestions {...props} />
    </MemoryRouter>,
  );
  fireEvent.click(
    await screen.findByRole("button", { name: `Xem trước ${chicken.name}` }),
  );
  expect(
    await screen.findByText("Không đáp ứng mục tiêu dinh dưỡng"),
  ).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Áp dụng vào thực đơn" }),
  ).not.toBeInTheDocument();
});

it("blocks stale and already-eaten source dishes", () => {
  const { props, plan, data, item } = setup();
  const view = render(
    <MemoryRouter>
      <ChatDishSuggestions {...props} plan={{ ...plan, version: 2 }} />
    </MemoryRouter>,
  );
  expect(screen.getByText(/Thực đơn đã thay đổi/)).toBeVisible();
  expect(
    screen.queryByRole("button", { name: /Xem trước Gà/ }),
  ).not.toBeInTheDocument();
  data.completedMeals.push(`${plan.id}:${item.id}`);
  view.rerender(
    <MemoryRouter>
      <ChatDishSuggestions {...props} />
    </MemoryRouter>,
  );
  expect(screen.getByText(/Món này đã ăn hoặc đang khóa/)).toBeVisible();
  expect(mealPlanService.swap).not.toHaveBeenCalled();
});
