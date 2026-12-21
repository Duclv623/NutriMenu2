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
  matchesDishTerm,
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

it("matches chicken meat separately from chickpeas, eggs and turkey", () => {
  const food = { ...createDemoData().foods[0], ingredients: [] };
  for (const term of ["gà", "ga"]) {
    for (const name of ["Đậu gà luộc", "Trứng gà ta", "Gà tây hấp"]) {
      expect(matchesDishTerm({ ...food, name }, term)).toBe(false);
    }
    expect(matchesDishTerm({ ...food, name: "Đậu gà xào thịt gà" }, term)).toBe(true);
  }
});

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
    loadChatMeals: vi.fn().mockResolvedValue(undefined),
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
  const dialog = screen.getByRole("dialog", { name: `Đưa ${chicken.name} vào thực đơn` });
  expect(dialog).toContainElement(document.activeElement as HTMLElement);
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Bữa trưa · Thịt vịt om cà chua" }),
  );
  expect(onPrepare).toHaveBeenCalledWith(item, chicken);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("keeps an unapproved catalog dish viewable without starting a swap before a plan is selected", () => {
  const { props, data, chicken, onPrepare } = setup(true);
  data.foods = [{ ...chicken, type2PlanEligible: false }];
  render(<MemoryRouter><ChatDishSuggestions {...props} plan={undefined} /></MemoryRouter>);
  expect(screen.getByText("Danh mục chưa duyệt món này để lập thực đơn típ 2.")).toBeVisible();
  const apply = screen.getByRole("button", { name: `Áp dụng ${chicken.name} vào thực đơn` });
  expect(apply).toBeDisabled();
  fireEvent.click(apply);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("button", { name: `Xem món ${chicken.name}` })).toBeEnabled();
  expect(onPrepare).not.toHaveBeenCalled();
});

it("distinguishes target plans on the same date and lets users leave a skipped day", async () => {
  const { data, plan, props, chicken, item } = setup(true);
  const skipped = { ...plan, id: "other", version: 3, skippedItems: [item] };
  data.plans.push(skipped);
  const view = render(<MemoryRouter><ChatDishSuggestions {...props} /></MemoryRouter>);
  const choose = screen.getByRole("button", { name: `Áp dụng ${chicken.name} vào thực đơn` });
  await waitFor(() => expect(choose).toBeEnabled());
  fireEvent.click(choose);
  const select = screen.getByLabelText("Ngày áp dụng");
  expect(within(select).getByRole("option", { name: /Mã other · Bản 3/ })).toBeVisible();
  fireEvent.change(select, { target: { value: skipped.id } });
  expect(props.onSelectPlan).toHaveBeenCalledWith(skipped.id);
  view.rerender(<MemoryRouter><ChatDishSuggestions {...props} plan={skipped} /></MemoryRouter>);
  expect(screen.getByText(/chỉ tính các món còn lại/)).toBeVisible();
  expect(select).toBeEnabled();
  expect(choose).toBeDisabled();
  fireEvent.change(select, { target: { value: plan.id } });
  expect(props.onSelectPlan).toHaveBeenLastCalledWith(plan.id);
  expect(mealPlanService.swap).not.toHaveBeenCalled();
});

it("waits for target options before reporting that a new date has no matches", async () => {
  const { data, plan, props, chicken } = setup(true);
  const other = { ...plan, id: "pending", date: "2027-01-03" };
  data.plans.push(other);
  const view = render(<MemoryRouter><ChatDishSuggestions {...props} /></MemoryRouter>);
  const choose = screen.getByRole("button", { name: `Áp dụng ${chicken.name} vào thực đơn` });
  await waitFor(() => expect(choose).toBeEnabled());
  fireEvent.click(choose);
  let finish!: (value: Response) => void;
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(resolve => { finish = resolve; })));
  view.rerender(<MemoryRouter><ChatDishSuggestions {...props} plan={other} /></MemoryRouter>);
  expect(screen.getByText(/Đang kiểm tra món thay thế/)).toBeVisible();
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.queryByText(/Chưa có khẩu phần thay thế/)).toBeNull();
  finish(Response.json([]));
  expect(await dialog.findByText(/Chưa có khẩu phần thay thế/)).toBeVisible();
  expect(dialog.queryByRole("button", {name: /Bữa trưa/})).toBeNull();
  fireEvent.keyDown(document, {key: "Escape"});
  expect(screen.queryByRole("dialog")).toBeNull();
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

it("enables screened tofu and explains unresolved seasoning or a matching soy allergy", async () => {
  const { props, data, chicken } = setup(true);
  data.profile.allergies = ["Trứng", "Hải sản"];
  const tofu = {
    ...chicken, id: "tofu", name: "Đậu phụ luộc", ingredients: [], ingredientsComplete: false,
    nutritionBasis: "NIN_SOURCE_PORTION", type2ReferenceEligible: true, catalogUse: "type2" as const,
    allergens: ["ALLERGEN_SOY"],
    allergenScreening: { basis: "image" as const, detected: ["ALLERGEN_SOY"], unresolved: [], unclearIngredients: [] },
  };
  vi.stubGlobal("fetch", vi.fn(async () => Response.json([{
    itemId: props.plan.items[0].id, dishId: tofu.id, amount: 1, portions: [1], nutrition: tofu.nutrition,
  }])));
  data.foods = [tofu, {
    ...tofu, id: "tofu2", name: "Đậu phụ kho nấm",
    allergenScreening: { ...tofu.allergenScreening, unresolved: ["ALLERGEN_EGG"], unclearIngredients: ["Bột canh"] },
  }];
  const view = () => (
    <MemoryRouter>
      <ChatDishSuggestions {...props} query={{ terms: ["đậu phụ"] }} />
    </MemoryRouter>
  );
  const result = render(view());
  const apply = () => screen.getByRole("button", { name: "Áp dụng Đậu phụ luộc vào thực đơn" });
  await waitFor(() => expect(apply()).toBeEnabled());
  expect(screen.getByRole("button", { name: "Áp dụng Đậu phụ kho nấm vào thực đơn" })).toBeDisabled();
  expect(screen.getByText(/Bột canh/)).toBeVisible();
  data.profile.allergies = ["Đậu nành"];
  result.rerender(view());
  expect(apply()).toBeDisabled();
  expect(screen.getByLabelText("Lý do chưa thể áp dụng Đậu phụ luộc")).toHaveTextContent("Đậu nành");
});

it("keeps six tofu matches visible without reclassifying them when allergy data is missing", () => {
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
  expect(screen.queryByText("Chỉ tra cứu")).toBeNull();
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
      "Hồ sơ ghi dị ứng hải sản, chưa rõ có bao gồm cá hay không.",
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
    within(dialog).getByText("Chưa thể áp dụng vào thực đơn."),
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

it.each([false, true])("previews without writing and applies only the approved selection (repeat %s)", async repeated => {
  const { props, plan, chicken, item, editor, onSaved } = setup();
  const repeat = repeated ? { date: plan.date, dishId: chicken.id,
    occurrences: [{ date: "2026-02-01", completed: true }] } : undefined;
  vi.stubGlobal("fetch", vi.fn(async () => Response.json([{
    itemId: item.id, dishId: chicken.id, amount: 1, portions: [1], nutrition: chicken.nutrition, repeat,
  }])));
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
  if (repeat) {
    expect(mealPlanService.previewSwap).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Xác nhận ăn lại")).toHaveTextContent(/Đã ăn/);
    fireEvent.click(screen.getByRole("button", { name: "Vẫn chọn món này" }));
  }
  const preview = await screen.findByLabelText("Xem trước đổi món");
  expect(mealPlanService.previewSwap).toHaveBeenCalledWith(plan, item.id, chicken.id, 1, expect.any(Object), undefined, repeat);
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
    repeat,
  );
});

it.each(["dinner match", "lunch only", "empty"])("scopes ingredient options and previews to dinner (%s)", async mode => {
  const { props, data, plan, item, chicken, editor } = setup();
  const beef = { ...chicken, id: "beef", name: "Bò hấp gừng" };
  data.foods.push(beef);
  const dinner = { ...item, id: "dinner", meal: "dinner" as const };
  const second = { ...dinner, id: "second", name: "Đậu luộc" };
  const current = { ...plan, items: [item, dinner, second] };
  const option = { itemId: item.id, dishId: beef.id, amount: 1, portions: [1], nutrition: beef.nutrition };
  const options = mode === "empty" ? [] : [option];
  if (mode === "dinner match") options.push({ ...option, itemId: second.id, amount: 1.5, portions: [1.5] });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(options)));
  render(<MemoryRouter><ChatDishSuggestions {...props} plan={current}
    editor={{ ...editor, targetMeal: "dinner", itemIds: [dinner.id, second.id], preferredTerms: ["bò"] }} /></MemoryRouter>);
  expect(screen.queryByRole("combobox")).toBeNull();
  if (mode !== "dinner match") {
    expect(await screen.findByText(/Chưa có món nào khớp với “bò” có thể đổi vào bữa tối/)).toBeVisible();
    expect(screen.queryByRole("button", { name: /Xem trước/ })).toBeNull();
    return;
  }
  const choose = await screen.findByRole("button", { name: "Xem trước Bò hấp gừng" });
  expect(choose.closest("article")).toHaveTextContent("Thay Đậu luộc · Bữa tối");
  vi.mocked(mealPlanService.previewSwap).mockResolvedValueOnce({ ...current, validationPassed: true,
    solverStatus: "FEASIBLE", changeSignature: "signature", items: [item, dinner, { ...second, dishId: beef.id, servingMultiplier: 1.5 }] });
  fireEvent.click(choose);
  const preview = await screen.findByLabelText("Xem trước đổi món");
  expect(preview).toHaveTextContent("Đậu luộc");
  expect(mealPlanService.previewSwap).toHaveBeenCalledWith(current, second.id, beef.id, 1.5,
    expect.objectContaining({ preferredTerms: ["bò"], replaceDish: true }), undefined, undefined);
  expect(mealPlanService.swap).not.toHaveBeenCalled();
});

it("allows another source after an empty response without exposing an empty manual editor", async () => {
  const { props, data, plan, item, editor, chicken, onFood } = setup();
  data.disliked = ["chicken2"];
  const dinner = { ...item, id: "dinner", meal: "dinner" as const };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json([{ itemId: dinner.id, dishId: chicken.id, amount: 1, portions: [1], nutrition: chicken.nutrition }])));
  render(<MemoryRouter><ChatDishSuggestions {...props} plan={{ ...plan, items: [item, dinner] }}
    editor={{ ...editor, itemIds: [item.id, dinner.id] }} /></MemoryRouter>);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: item.id } });
  expect(await screen.findByText(/Chưa có phương án đổi được xác nhận.*“gà”/)).toBeVisible();
  const references = within(screen.getByRole("region", { name: "Món cùng nhóm để tham khảo" }));
  const buttons = references.getAllByRole("button");
  expect(buttons).toHaveLength(2);
  expect(buttons[1]).toHaveAccessibleName("Xem món Gà kho gừng");
  expect(references.getByText(/Bạn đã đánh dấu không thích món này/)).toBeVisible();
  expect(buttons[0]).toHaveAccessibleName(`Xem món ${chicken.name}`);
  fireEvent.click(buttons[0]);
  expect(onFood).toHaveBeenCalledWith(chicken, true);
  expect(mealPlanService.previewSwap).not.toHaveBeenCalled();
  expect(screen.queryByText(/Tự chọn món/)).toBeNull();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: dinner.id } });
  expect(await screen.findByRole("button", { name: `Xem trước ${chicken.name}` })).toBeEnabled();
  expect(screen.queryByRole("region", { name: "Món cùng nhóm để tham khảo" })).toBeNull();
  expect(screen.getByRole("combobox")).toHaveValue(dinner.id);
});

it("keeps references hidden on a failed lookup and for portion-only edits", async () => {
  const { props, editor } = setup();
  vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(Response.json([])));
  const view = render(<MemoryRouter><ChatDishSuggestions {...props} /></MemoryRouter>);
  await screen.findByRole("button", { name: "Thử lại" });
  expect(screen.queryByText("Món cùng nhóm để tham khảo")).toBeNull();
  view.rerender(<MemoryRouter><ChatDishSuggestions {...props}
    editor={{ ...editor, replaceDish: false, keepDish: true, servingFactor: 0.5 }} /></MemoryRouter>);
  await screen.findByText(/Không có khẩu phần của món này/);
  expect(screen.queryByText("Món cùng nhóm để tham khảo")).toBeNull();
});

it.each(["cancel", "double", "expired", "conflict"])("handles %s after a checked preview", async mode => {
  const { props, plan, chicken, item, onSaved } = setup();
  const next = { ...plan, validationPassed: true, solverStatus: "FEASIBLE" as const,
    changeSignature: "signature", items: [{ ...item, dishId: chicken.id, name: chicken.name }] };
  vi.mocked(mealPlanService.previewSwap).mockResolvedValueOnce(next);
  render(<MemoryRouter><ChatDishSuggestions {...props} /></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: `Xem trước ${chicken.name}` }));
  const panel = await screen.findByLabelText("Xem trước đổi món");
  const apply = within(panel).getByRole("button", { name: "Áp dụng vào thực đơn" });
  if (mode === "cancel") {
    fireEvent.click(within(panel).getByText("Hủy xem trước"));
    expect(mealPlanService.swap).not.toHaveBeenCalled();
  } else if (mode === "double") {
    vi.mocked(mealPlanService.swap).mockResolvedValueOnce({ ...next, version: 2 });
    fireEvent.click(apply);
    fireEvent.click(apply);
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(mealPlanService.swap).toHaveBeenCalledTimes(1);
    return;
  } else {
    vi.mocked(mealPlanService.swap).mockRejectedValueOnce(new Error(mode === "expired" ? "Hết phiên" : "Lịch đã thay đổi"));
    fireEvent.click(apply);
    expect(await screen.findByText(/tải lại thực đơn để kiểm tra/)).toBeVisible();
    if (mode === "conflict") {
      fireEvent.click(screen.getByText("Tải lại thực đơn"));
      await waitFor(() => expect(screen.queryByText("Tải lại thực đơn")).toBeNull());
      expect(useApp().loadChatMeals).toHaveBeenCalledWith(true);
      expect(mealPlanService.previewSwap).toHaveBeenCalledTimes(1);
    }
    expect(mealPlanService.swap).toHaveBeenCalledTimes(1);
  }
  expect(onSaved).not.toHaveBeenCalled();
  expect(screen.queryByLabelText("Xem trước đổi món")).toBeNull();
});

it.each(["plan", "portion", "version", "save"])("refuses a mismatched %s response", async field => {
  const { props, plan, item, chicken, onSaved } = setup();
  const next = { ...plan, validationPassed: true, solverStatus: "FEASIBLE" as const, changeSignature: "signature",
    items: [{ ...item, dishId: chicken.id, name: chicken.name, servingMultiplier: field === "portion" ? 2 : 1 }] };
  vi.mocked(mealPlanService.previewSwap).mockResolvedValueOnce({
    ...next, id: field === "plan" ? "other" : plan.id, version: field === "version" ? plan.version + 1 : plan.version,
  });
  render(<MemoryRouter><ChatDishSuggestions {...props} /></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: `Xem trước ${chicken.name}` }));
  if (field === "save") {
    vi.mocked(mealPlanService.swap).mockResolvedValueOnce(next);
    fireEvent.click(await screen.findByRole("button", { name: "Áp dụng vào thực đơn" }));
    expect(await screen.findByText(/chưa xác nhận đúng/)).toBeVisible();
  } else {
    expect(await screen.findByText(/Bản xem trước chưa khớp/)).toBeVisible();
    expect(mealPlanService.swap).not.toHaveBeenCalled();
  }
  expect(screen.queryByLabelText("Xem trước đổi món")).toBeNull();
  expect(onSaved).not.toHaveBeenCalled();
});

it("allows a different active item to change without exposing skipped controls", async () => {
  const { props, plan, item } = setup();
  render(<MemoryRouter><ChatDishSuggestions {...props} plan={{ ...plan, skippedItems: [{ ...item, id: "old" }] }} /></MemoryRouter>);
  expect(screen.getByText(/chỉ tính các món còn lại/)).toBeVisible();
  expect(screen.queryByText(/Khôi phục|Món đã bỏ qua/)).toBeNull();
  expect(await screen.findByRole("button", { name: /Xem trước Gà luộc/ })).toBeEnabled();
  expect(fetch).toHaveBeenCalled();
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
  expect(screen.getByText(/Món đã được ghi nhận là đã ăn/)).toBeVisible();
  expect(screen.queryByText(/Bỏ giữ/)).toBeNull();
  expect(screen.getByRole("link", { name: "Mở thực đơn ngày này" })).toHaveAttribute("href", `/thuc-don?date=${plan.date}&plan=${plan.id}`);
  expect(fetch).not.toHaveBeenCalled();
  expect(mealPlanService.swap).not.toHaveBeenCalled();
});

it("shows both reasons only when both apply and restores swap options after release", async () => {
  const { props, plan, item, chicken } = setup();
  const card = (locked: boolean, completed: boolean) => (
    <MemoryRouter><ChatDishSuggestions {...props} plan={{ ...plan, items: [{ ...item, locked, completed }] }} /></MemoryRouter>
  );
  const view = render(card(true, false));
  expect(screen.getByText(/Bạn không thể thay món này/)).toBeVisible();
  expect(screen.queryByText(/ghi nhận là đã ăn/)).toBeNull();
  view.rerender(card(true, true));
  const note = screen.getByRole("note");
  expect(note).toHaveTextContent("Bạn không thể thay món này");
  expect(note).not.toHaveTextContent("Bỏ giữ");
  expect(note).toHaveTextContent("ghi nhận là đã ăn");
  expect(fetch).not.toHaveBeenCalled();
  view.rerender(card(false, false));
  expect(await screen.findByRole("button", { name: `Xem trước ${chicken.name}` })).toBeEnabled();
  expect(screen.queryByRole("note")).toBeNull();
});
