import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { createDemoData } from "../data/seed";
import { ChatPage } from "../features/chatbot/pages/ChatPage";
import { rag } from "../features/chatbot/services/chatService";
import { MealChangeModal } from "../features/meals/components/MealChangeModal";
import { mealPlanService } from "../features/meals/services/mealPlanService";
import { useApp } from "../store/UserDataProvider";
import { ApiError } from "../lib/api";

vi.mock("../lib/config", () => ({ API_MODE: "api", RAG_ENABLED: true }));
vi.mock("../store/UserDataProvider", () => ({ useApp: vi.fn() }));
vi.mock("../features/chatbot/services/chatService", () => ({
  rag: { chat: vi.fn(), sessions: vi.fn(), context: vi.fn(), confirmMeal: vi.fn() },
  ragDocumentUrl: vi.fn(),
}));
vi.mock("../features/meals/services/mealPlanService", () => ({
  mealPlanService: { generate: vi.fn(), list: vi.fn(), previewSwap: vi.fn(), swap: vi.fn() },
}));

afterEach(() => vi.unstubAllGlobals());

function workspace() {
  const userData = createDemoData();
  for (const plan of userData.plans) {
    plan.dataMode = "api";
    plan.summary = {
      planned: { ...userData.foods[0].nutrition, energyKcal: 1743 },
      recorded: null, byMeal: {}, itemCount: plan.items.length, recordedCount: 0,
    };
  }
  vi.mocked(useApp).mockReturnValue({
    userData, user: { id: "test" }, chatMealsReady: true,
    update: vi.fn((mutate: (current: typeof userData) => typeof userData) => Object.assign(userData, mutate(userData))),
    toast: vi.fn(), reload: vi.fn(),
  } as unknown as ReturnType<typeof useApp>);
  vi.mocked(rag.sessions).mockResolvedValue([]);
  vi.mocked(rag.context).mockResolvedValue({ dataMode: "http", plan: userData.plans[0], profile: {} });
  return userData;
}

it("takes a catalog answer through details, target selection, checked preview and saved receipt", async () => {
  const data = workspace();
  data.profile = { ...data.profile, allergies: [], excludedFoods: [], confirmed: true, version: 1 };
  const base = data.foods[0];
  const duck = { ...base, id: "duck", name: "Thịt vịt om cà chua", meals: ["lunch" as const], ingredients: [], role: "PROTEIN_DISH" };
  const chicken = { ...duck, id: "chicken", name: "Gà luộc lá chanh", ingredients: [{ id: "ga", name: "Thịt gà", grams: 100 }] };
  data.foods = [duck, chicken];
  const item = { id: "lunch", dishId: duck.id, name: duck.name, meal: "lunch" as const, servingMultiplier: 1, locked: false };
  const plan = { ...data.plans[0], id: "current", profileVersion: 1, items: [item] };
  data.plans = [plan];
  vi.stubGlobal("fetch", vi.fn(async () => Response.json([{
    dishId: chicken.id, itemId: item.id, amount: 1, portions: [1], nutrition: chicken.nutrition,
  }])));
  const changed = { ...plan, validationPassed: true, solverStatus: "FEASIBLE" as const, changeSignature: "signature",
    items: [{ ...item, dishId: chicken.id, name: chicken.name }] };
  vi.mocked(rag.context).mockResolvedValue({ dataMode: "http", plan, profile: {} });
  vi.mocked(rag.chat).mockResolvedValueOnce({
    session_id: "session", message_id: "catalog", answer: "Bạn có thể xem các món gà trong hệ thống bên dưới.",
    history_saved: true, citations: [], warnings: [], dish_query: { terms: ["gà"] },
  }).mockResolvedValueOnce({
    session_id: "session", message_id: "change", answer: "Chọn món gà để xem trước.",
    history_saved: true, citations: [], warnings: [], meal_result: { view: "swap", context: { plan_id: plan.id },
      editor: { planId: plan.id, baseVersion: plan.version, itemIds: [item.id], instruction: "Đổi vịt sang gà", preferredTerms: [chicken.name], replaceDish: true } },
  });
  vi.mocked(mealPlanService.previewSwap).mockResolvedValue(changed);
  vi.mocked(mealPlanService.swap).mockResolvedValue({ ...changed, version: plan.version + 1 });
  vi.mocked(rag.confirmMeal).mockResolvedValue(undefined);
  render(<MemoryRouter initialEntries={["/tro-ly?plan=current"]}><ChatPage /></MemoryRouter>);
  await screen.findByText("Đã đọc thực đơn");
  fireEvent.change(screen.getByLabelText("Nhập câu hỏi"), { target: { value: "có những món nào làm từ thịt gà" } });
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  fireEvent.click(await screen.findByRole("button", { name: `Xem món ${chicken.name}` }));
  expect(screen.getByRole("dialog", { name: "Chi tiết món ăn" })).toBeVisible();
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(screen.getByRole("button", { name: /Áp dụng Gà luộc lá chanh/ })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: `Áp dụng ${chicken.name} vào thực đơn` }));
  fireEvent.click(screen.getByRole("button", { name: `Bữa trưa · ${duck.name}` }));
  const choose = await screen.findByRole("button", { name: `Xem trước ${chicken.name}` });
  expect(vi.mocked(rag.chat).mock.calls[1][5]).toEqual({ itemId: item.id, action: "swap" });
  fireEvent.click(choose);
  const preview = await screen.findByLabelText("Xem trước đổi món");
  expect(mealPlanService.swap).not.toHaveBeenCalled();
  fireEvent.click(within(preview).getByRole("button", { name: "Áp dụng vào thực đơn" }));
  expect(await screen.findByText(`Đã lưu ${chicken.name}, 1 suất.`)).toBeVisible();
  await waitFor(() => expect(rag.confirmMeal).toHaveBeenCalledWith("session", "change", {
    planId: plan.id, version: plan.version + 1, itemId: item.id,
  }));
  expect(data.plans[0].items[0].dishId).toBe(chicken.id);
});

it("keeps the transcript when a plan is selected without showing an old setup action", async () => {
  const data = workspace();
  vi.mocked(rag.chat).mockResolvedValue({
    session_id: "session", message_id: "reply", answer: "Đã chuẩn bị yêu cầu",
    citations: [], warnings: [],
    meal_result: { view: "generate", generation: {
      date: "2026-12-21", days: 7,
    } },
  });
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Nhập câu hỏi"), { target: { value: "Lên thực đơn 7 ngày" } });
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  await screen.findByText("Đã chuẩn bị yêu cầu");
  expect(screen.queryByRole("button", { name: /thiết lập.*thực đơn/i })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Thực đơn muốn hỏi"), { target: { value: data.plans[0].id } });
  expect(await screen.findByText("Đã đọc thực đơn")).toBeInTheDocument();
  expect(within(screen.getByRole("log")).getByText("Lên thực đơn 7 ngày")).toBeInTheDocument();
});

it("selects the day returned by a dated question and sends that plan on the next turn", async () => {
  const data = workspace();
  const today = { ...data.plans[0], id: "11", date: "2026-12-11" };
  const future = { ...data.plans[0], id: "13", date: "2026-12-13" };
  data.plans = [future, today];
  vi.mocked(rag.context).mockImplementation(async id => ({ dataMode: "http", plan: id === "11" ? today : future, profile: {} }));
  vi.mocked(rag.chat).mockResolvedValue({
    session_id: "session", message_id: "reply", answer: "Thực đơn ngày 11/12/2026", citations: [], warnings: [],
    meal_result: { view: "show", dataMode: "http", context: { plan_id: "11" }, plan: { items: [] } },
  });
  render(<MemoryRouter initialEntries={["/tro-ly?plan=13"]}><ChatPage /></MemoryRouter>);
  await screen.findByText("Đã đọc thực đơn");
  const ask = (value: string) => {
    fireEvent.change(screen.getByLabelText("Nhập câu hỏi"), { target: { value } });
    fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  };
  ask("Thực đơn hôm nay có gì?");
  await screen.findByText("Thực đơn ngày 11/12/2026");
  expect(screen.getByLabelText("Thực đơn muốn hỏi")).toHaveValue("11");
  await screen.findByText("Đã đọc thực đơn");
  ask("Bữa tối có gì?");
  await waitFor(() => expect(rag.chat).toHaveBeenCalledTimes(2));
  expect(vi.mocked(rag.chat).mock.calls.map(call => call[3])).toEqual(["13", "11"]);
  expect(vi.mocked(rag.chat).mock.calls[1][1]).toBe("session");
  expect(mealPlanService.generate).not.toHaveBeenCalled();
});

function createTomorrow(existing = true) {
  const data = workspace();
  const plan = { ...data.plans[0], id: "created", date: "2026-12-12", version: 1 };
  const dish = data.foods.find(food => food.id === plan.items[0].dishId)!;
  const extraDish = data.foods.find(food => food.id === "sua-chua")!;
  plan.items = [...plan.items, { id: "breakfast-extra", meal: "breakfast", dishId: extraDish.id, locked: false, servingMultiplier: 0.5 }];
  data.foods = data.foods.map(food => food.id === dish.id ? { ...food, image: "/food-images/example.jpg" } : food);
  vi.mocked(rag.chat).mockResolvedValue({
    session_id: "session", message_id: "reply", answer: "Đã nhận yêu cầu tạo thực đơn.",
    citations: [], warnings: [],
    meal_result: { view: "generate", autoCreate: true, generation: {
      date: plan.date, days: 1,
    } },
  });
  vi.mocked(rag.context).mockResolvedValue({ dataMode: "http", plan, profile: {} });
  vi.mocked(rag.confirmMeal).mockResolvedValue(undefined);
  vi.mocked(mealPlanService.list).mockResolvedValue(existing ? [plan] : []);
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Nhập câu hỏi"), { target: { value: "Tạo thực đơn ngày mai cho tôi" } });
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  return { plan, dish, extraDish };
}

it("creates tomorrow's menu and displays the dishes inline without a settings dialog", async () => {
  const { plan, dish, extraDish } = createTomorrow(false);
  vi.mocked(mealPlanService.generate).mockResolvedValue([plan]);
  const details = await screen.findByRole("button", { name: `Xem chi tiết ${dish.name}` }, { timeout: 3000 });
  expect(mealPlanService.generate).toHaveBeenCalledWith({
    date: plan.date, days: 1,
  }, 1);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("img", { name: dish.name })).toBeInTheDocument();
  const breakfast = details.closest("section")!;
  const more = within(breakfast).getByRole("button", { name: "Xem thêm 1 món bữa sáng" });
  expect(within(breakfast).queryByRole("button", { name: `Xem chi tiết ${extraDish.name}` })).not.toBeInTheDocument();
  fireEvent.click(more);
  expect(more).toHaveAttribute("aria-expanded", "true");
  expect(within(breakfast).getByRole("button", { name: `Xem chi tiết ${extraDish.name}` })).toBeVisible();
  fireEvent.click(more);
  expect(more).toHaveAttribute("aria-expanded", "false");
  await waitFor(() => expect(rag.confirmMeal).toHaveBeenCalledWith("session", "reply",
    expect.objectContaining({ planId: plan.id, version: plan.version })));
  fireEvent.click(details);
  expect(screen.getByRole("dialog", { name: "Chi tiết món ăn" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Khẩu phần trong thực đơn" })).toBeInTheDocument();
});

it.each([409, 500])("reconciles status %s with existing dishes without confirming a new plan", async (status) => {
  vi.mocked(mealPlanService.generate).mockRejectedValue(new ApiError("Lỗi tạo thực đơn", status));
  const { dish } = createTomorrow();
  expect(await screen.findByText(/^Bạn đã có thực đơn cho ngày 12 tháng 12\..*1\.743 kcal\.$/, {}, { timeout: 3000 })).toBeInTheDocument();
  expect(await screen.findByRole("button", { name: `Xem chi tiết ${dish.name}` })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /thử lại cho/i })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /thiết lập.*thực đơn/i })).not.toBeInTheDocument();
  expect(rag.confirmMeal).not.toHaveBeenCalled();
});

it("retries a failed creation with the original date and displays the saved plan in the same chat", async () => {
  vi.mocked(mealPlanService.generate).mockRejectedValueOnce(new ApiError("Lỗi máy chủ", 500));
  const { plan, dish } = createTomorrow(false);
  const retry = await screen.findByRole("button", { name: "Thử lại cho 12/12" });
  expect(screen.getByText(/Chưa tạo được thực đơn cho Thứ Bảy, 12\/12\/2026\./i)).toBeVisible();
  vi.mocked(mealPlanService.generate).mockResolvedValueOnce([plan]);
  vi.mocked(mealPlanService.list).mockResolvedValue([plan]);

  fireEvent.click(retry);
  expect(await screen.findByRole("button", { name: `Xem chi tiết ${dish.name}` }, { timeout: 3000 })).toBeVisible();
  const [first, second] = vi.mocked(mealPlanService.generate).mock.calls;
  expect(first?.[0].date).toBe("2026-12-12");
  expect(second).toEqual(first);
  expect(mealPlanService.generate).toHaveBeenCalledTimes(2);
  expect(rag.chat).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button", { name: "Thử lại cho 12/12" })).not.toBeInTheDocument();
});

it("shows streamed nutrition text before the request resolves and adds sources on completion", async () => {
  workspace();
  const first = "Hãy xem khẩu phần ghi trên nhãn.";
  const answer = `${first} Sau đó đối chiếu năng lượng, carbohydrate và chất xơ cho khẩu phần bạn thực sự dùng.`;
  const result = {
    session_id: "session", message_id: "nutrition", answer,
    citations: [{ id: "S1", title: "Nhãn dinh dưỡng", quote: "Khẩu phần", source_url: "https://example.test" }], warnings: [],
  };
  const finish = vi.fn<() => void>();
  vi.mocked(rag.chat).mockImplementationOnce((...args) => new Promise(resolve => {
    args[7]?.(first);
    finish.mockImplementation(() => resolve(result));
  }));
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Nhập câu hỏi"), { target: { value: "Cách đọc nhãn dinh dưỡng?" } });
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  await waitFor(() => expect(screen.getByRole("log").querySelector(".message-revealing")).toHaveTextContent(/^Hãy/));
  const streamedMessage = screen.getByRole("log").querySelector(".chat-message.assistant");
  const visibleText = streamedMessage?.querySelector(".message-text")?.textContent;
  expect(screen.queryByText(answer)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Nhãn dinh dưỡng/ })).not.toBeInTheDocument();
  await act(async () => finish());
  expect(screen.getByRole("log").querySelector(".chat-message.assistant")).toBe(streamedMessage);
  expect(streamedMessage?.querySelector(".message-text")?.textContent).toContain(visibleText);
  expect(await screen.findByText(answer)).toBeVisible();
  expect(await screen.findByRole("button", { name: /Nhãn dinh dưỡng/ })).toBeVisible();
});

it("shows the saved dinner dishes below the answer that gives their total calories", async () => {
  const data = workspace();
  const answer = "Bữa tối gồm cơm cá. Bữa tối có 330 kcal theo phần ăn đang lưu.";
  const dinner = data.plans[0].items.find(item => item.meal === "dinner")!;
  const breakfast = data.plans[0].items.find(item => item.meal === "breakfast")!;
  const food = data.foods.find(food => food.id === dinner.dishId)!;
  const snapshot = (item: typeof dinner) => ({
    id: item.id, recipeId: item.dishId, name: data.foods.find(food => food.id === item.dishId)!.name,
    mealType: item.meal.toUpperCase() as Uppercase<typeof item.meal>, unit: "serving" as const, amount: item.servingMultiplier,
    nutrients: { energyKcal: 330, proteinG: 20, fatG: 9, carbohydrateG: 30, fiberG: 3, sodiumMg: 80 },
  });
  const finish = vi.fn<() => void>();
  vi.mocked(rag.chat).mockImplementationOnce((...args) => new Promise(resolve => {
    args[7]?.("Bữa tối gồm");
    finish.mockImplementation(() => resolve({
      session_id: "session", message_id: "dinner", answer, citations: [], warnings: [],
      meal_result: { view: "nutrition", showDishes: true, selectedItemIds: [dinner.id], plan: { items: [snapshot(breakfast), snapshot(dinner)] } },
    }));
  }));
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Nhập câu hỏi"), { target: { value: "Bữa tối có gì và bao nhiêu calo?" } });
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  expect(await screen.findByText("Bữa tối gồm")).toBeVisible();
  expect(screen.queryByRole("region", { name: "Bữa tối" })).not.toBeInTheDocument();
  await act(async () => finish());
  const card = await screen.findByRole("region", { name: "Bữa tối" });
  expect(within(card).getAllByRole("button")).toHaveLength(1);
  expect(screen.getByText(answer).compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(within(card).getByRole("button", { name: `Xem chi tiết ${food.name}` }));
  expect(screen.getByRole("dialog", { name: "Chi tiết món ăn" })).toHaveTextContent("330 kcal");
});

it("offers only the same dish and half the original portion for a half-portion request", async () => {
  const plan = workspace().plans[0];
  const item = plan.items[1];
  const fetchOptions = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json([{
    dishId: item.dishId, itemId: item.id, amount: 0.5, portions: [0.5], nutrition: item.nutrition, energyByPortion: { "0.5": 173 },
  }]));
  render(<MemoryRouter><MealChangeModal onClose={vi.fn()} plan={plan} item={item} editor={{
    planId: plan.id, baseVersion: plan.version, itemIds: [item.id],
    instruction: "Giảm khẩu phần đi một nửa", keepDish: true, servingFactor: 0.5, servingDirection: -1,
  }} /></MemoryRouter>);
  await vi.waitFor(() => expect(screen.getByLabelText("Khẩu phần")).toHaveValue("0.5"));
  expect(fetchOptions).toHaveBeenCalledWith("/api/meal-plans/" + plan.id + "/replacement-options", expect.objectContaining({method: "POST"}));
  expect(JSON.parse(String(fetchOptions.mock.calls[0][1]?.body))).toMatchObject({
    itemId: item.id, intent: { keepDish: true, servingFactor: 0.5, servingDirection: -1 },
  });
  expect(screen.getByText(/173 kcal/)).toBeVisible();
  fetchOptions.mockRestore();
  expect(screen.getByLabelText("Món thay thế")).toHaveValue(item.dishId);
  expect(within(screen.getByLabelText("Món thay thế")).getAllByRole("option")).toHaveLength(1);
  expect(screen.getByLabelText("Khẩu phần")).toHaveValue("0.5");
  expect(within(screen.getByLabelText("Khẩu phần")).getAllByRole("option")).toHaveLength(1);
});
