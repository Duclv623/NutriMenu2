import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { createDemoData } from "../data/seed";
import { ChatPage } from "../features/chatbot/pages/ChatPage";
import { ChatItemStatus, mealPlanIntroduction } from "../features/chatbot/components/ChatMealPlan";
import { matchesMealChange, matchesGeneration } from "../features/meals/services/mealChangeValidation";
import { rag } from "../features/chatbot/services/chatService";
import { MealChangeModal } from "../features/meals/components/MealChangeModal";
import { mealPlanService } from "../features/meals/services/mealPlanService";
import { useApp } from "../store/UserDataProvider";
import { ApiError } from "../lib/api";
import { profileService } from "../features/profile/services/profileService";
vi.mock("../features/profile/services/profileService", () => ({ profileService: { get: vi.fn() } }));

vi.mock("../lib/config", () => ({ API_MODE: "api", RAG_ENABLED: true }));
vi.mock("../store/UserDataProvider", () => ({ useApp: vi.fn() }));
vi.mock("../features/chatbot/services/chatService", async (importOriginal) => ({
  ...await importOriginal<typeof import("../features/chatbot/services/chatService")>(),
  rag: { chat: vi.fn(), sessions: vi.fn(), context: vi.fn(), confirmMeal: vi.fn(), feedback: vi.fn() },
  ragDocumentUrl: vi.fn(),
}));
vi.mock("../features/meals/services/mealPlanService", () => ({
  mealPlanService: { generate: vi.fn(), generationOptions: vi.fn(), list: vi.fn(), previewSwap: vi.fn(), swap: vi.fn() },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("shows the saved dish name after a catalog rename and falls back for legacy plans", () => {
  const { plans, foods } = createDemoData();
  const plan = plans[0];
  const item = { ...plan.items[0], name: "Tên lúc lưu" };
  const food = { ...foods.find(f => f.id === item.dishId)!, name: "Tên mới" };
  const summary = () => mealPlanIntroduction([{ date: plan.date, planId: plan.id }], [{ ...plan, items: [item] }], [food], true);
  expect(summary()).toContain("Tên lúc lưu");
  item.name = "";
  expect(summary()).toContain("Tên mới");
});

function openChatOptions() {
  fireEvent.click(screen.getByRole("button", { name: "Tùy chọn hội thoại", expanded: false }));
}

function workspace() {
  const userData = createDemoData();
  vi.mocked(profileService.get).mockResolvedValue(userData.profile);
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
    toast: vi.fn(), reload: vi.fn(), loadChatMeals: vi.fn().mockResolvedValue(undefined),
  } as unknown as ReturnType<typeof useApp>);
  vi.mocked(rag.sessions).mockResolvedValue([]);
  vi.mocked(rag.context).mockResolvedValue({ dataMode: "http", plan: userData.plans[0], profile: {} });
  return userData;
}

it("waits for linked plans to load and rejects unknown plan IDs without querying the chat API", async () => {
  const data = workspace();
  const app = useApp();
  data.plans = [];
  vi.mocked(useApp).mockReturnValue({ ...app, chatMealsReady: false });
  const page = <MemoryRouter initialEntries={["/tro-ly?plan=unknown"]}><ChatPage /></MemoryRouter>;
  const view = render(page);
  expect(screen.getByText("Đang tải thực đơn…")).toBeInTheDocument();
  expect(screen.queryByText(/không còn trong tài khoản/)).toBeNull();
  vi.mocked(useApp).mockReturnValue({ ...app, chatMealsReady: true });
  view.rerender(<MemoryRouter initialEntries={["/tro-ly?plan=unknown"]}><ChatPage /></MemoryRouter>);
  expect(await screen.findByText(/không còn trong tài khoản/)).toBeVisible();
  expect(rag.context).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Bữa trưa của tôi có những món gì?"));
  expect(rag.chat).not.toHaveBeenCalled();
});

it("refuses stale context until the selected plan is reloaded", async () => {
  const data = workspace();
  const plan = data.plans[0];
  vi.mocked(rag.context).mockResolvedValueOnce({ dataMode: "http", profile: {}, plan: { ...plan, version: plan.version + 1 } });
  render(<MemoryRouter initialEntries={["/tro-ly?plan=" + plan.id]}><ChatPage /></MemoryRouter>);
  expect(await screen.findByText(/Thực đơn đã thay đổi hoặc chưa khớp/)).toBeVisible();
  fireEvent.click(screen.getByText("Bữa trưa của tôi có những món gì?"));
  expect(rag.chat).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(useApp().loadChatMeals).toHaveBeenCalledWith(true);
  expect(await screen.findByText("Đã đọc thực đơn")).toBeVisible();
});

it("hides the previous plan's choices and proposal when another plan on the same date is selected", async () => {
  const data = workspace();
  const plan = data.plans[0];
  const other = { ...plan, id: "other" };
  data.plans.push(other);
  vi.mocked(rag.context).mockImplementation(async id => ({ dataMode: "http", plan: id === "other" ? other : plan, profile: {} }));
  vi.mocked(rag.chat).mockResolvedValueOnce({
    session_id: "s", message_id: "m", answer: "Chọn bữa", citations: [], warnings: [], history_saved: true,
    meal_result: { context: { plan_id: plan.id, plan_version: plan.version },
      choices: [{ itemId: plan.items[0].id, label: "Chọn bún bữa tối", action: "swap" }],
      proposal: { id: "proposed", planId: plan.id, baseVersion: plan.version, expiresAt: 9999999999 } },
  });
  render(<MemoryRouter initialEntries={["/tro-ly?plan=" + plan.id]}><ChatPage /></MemoryRouter>);
  await screen.findByText("Đã đọc thực đơn");
  fireEvent.click(screen.getByText("Tôi muốn đổi món bữa tối."));
  await screen.findByText("Chọn bún bữa tối");
  expect(await screen.findByText("Xác nhận áp dụng thay đổi")).toBeVisible();
  openChatOptions();
  expect(screen.getAllByRole("option", { name: /Mã .* · Bản/ })).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("Thực đơn muốn hỏi"), { target: { value: other.id } });
  await screen.findByText("Đã đọc thực đơn");
  expect(screen.queryByText("Chọn bún bữa tối")).toBeNull();
  expect(screen.queryByText("Xác nhận áp dụng thay đổi")).toBeNull();
  expect(screen.getByText("Chọn bữa")).toBeVisible();
});

it("renders inline bullets, cited comparisons and the three plate portions when reopening a saved chat", async () => {
  const data = workspace();
  const rice = ["Gạo nứt có hàm lượng chất xơ cao hơn gạo trắng.", "Các khoáng chất và vitamin nhóm B cũng khác nhau.", "Cơm gạo nứt có kết cấu khác cơm trắng."];
  const corn = ["Ngô thuộc nhóm ngũ cốc, còn khoai thuộc nhóm khoai củ. [C1] [C4]", "Cả ngô và khoai đều là nguồn carbohydrate. [C4] [C5]", "Thành phần chất xơ và vitamin có thể khác nhau. [C1] [C5]"];
  const plate = ["nửa đĩa là rau không giàu tinh bột;", "một phần tư đĩa là nhóm thực phẩm giàu carbohydrate;", "và một phần tư đĩa còn lại là thực phẩm giàu protein."];
  const exchanges = [
    ["Cơm gạo nứt khác gì cơm trắng?", "Gạo nứt giữ lại lớp cám và mầm gạo. - " + rice.join(" - ")],
    ["So sánh dinh dưỡng giữa ngô và khoai", corn.join("  ")],
    ["Phương pháp đĩa thức ăn chia các nhóm thực phẩm như thế nào?", "Đĩa thức ăn chia thành ba phần chính: " + plate.join(" ") + " [C1] [C3] [C4] [C5]\n\nLưu ý khoai lang thuộc nhóm carbohydrate. [C2] [C3] [C5]"],
  ];
  const chat = {
    id: "saved-format", sessionId: "saved-format", updatedAt: "2026-12-14T05:00:00Z", title: "So sánh thực phẩm", loaded: true,
    messages: exchanges.flatMap(([question, answer], index) => [
      { id: "q" + index, role: "user" as const, text: question, historySaved: true },
      { id: "a" + index, role: "assistant" as const, text: answer, historySaved: true },
    ]),
  };
  data.conversations = [chat];
  vi.mocked(rag.sessions).mockResolvedValue([{ id: chat.id, created_at: chat.updatedAt, title: chat.title, message_count: 6 }]);
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  fireEvent.click(await screen.findByTitle(chat.title));
  const lists = await within(screen.getByRole("log")).findAllByRole("list");
  expect(lists.map(list => within(list).getAllByRole("listitem").map(item => item.textContent))).toEqual([rice, corn, plate]);
  expect(lists[2].nextElementSibling).toHaveTextContent("[C1] [C3] [C4] [C5]");
  expect(screen.getByText(/^Lưu ý khoai lang/)).toHaveTextContent("[C2] [C3] [C5]");
  expect(rag.chat).not.toHaveBeenCalled();
});

it("shows the dates of similar history entries and lets the user cancel deleting either one", async () => {
  const data = workspace();
  data.conversations = ["12", "13"].map(day => ({
    id: day, sessionId: day, updatedAt: `2026-12-${day}T07:15:00Z`, title: "Bữa trưa hôm nay",
    messages: [{ id: day, role: "assistant" as const, text: "Đang xem ngày " + day, historySaved: true }],
    loaded: true,
  }));
  vi.mocked(rag.sessions).mockResolvedValueOnce(data.conversations.map(c => ({
    id: c.id, created_at: c.updatedAt, title: c.title, message_count: 1,
  })));
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  const entries = screen.getAllByTitle("Bữa trưa hôm nay");
  expect(entries).toHaveLength(2);
  expect(entries[0].textContent).not.toEqual(entries[1].textContent);
  fireEvent.click(entries[1]);
  expect(await screen.findByText("Đang xem ngày 13")).toBeVisible();
  fireEvent.click(screen.getByLabelText(/Xóa Bữa trưa hôm nay .*12[-/]12/));
  const confirm = within(await screen.findByRole("dialog", { name: "Xóa cuộc trò chuyện?" }));
  expect(confirm.getByText(/Bữa trưa hôm nay.*12[-/]12/)).toBeVisible();
  fireEvent.click(confirm.getByRole("button", { name: "Hủy" }));
  expect(screen.getAllByTitle("Bữa trưa hôm nay")).toHaveLength(2);
  expect(screen.getByText("Đang xem ngày 13")).toBeVisible();
});

it.each([1, 7])("locks duplicate submits and closing until the %i-day dialog finishes", async count => {
  const data = workspace();
  data.profile.weightEnergy = { bmrKcal: 1500, maintenanceKcal: 2000, targetKcal: 2000 };
  data.plans = [];
  vi.mocked(mealPlanService.generationOptions).mockResolvedValue({ ids: [], conflicts: {} });
  let stop!: (error: Error) => void;
  vi.mocked(mealPlanService.generate).mockReturnValueOnce(new Promise((_, reject) => { stop = reject; }));
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  openChatOptions();
  fireEvent.click(screen.getByRole("button", { name: "Tạo thực đơn" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Tạo thực đơn" }));
  fireEvent.click(dialog.getByRole("button", { name: count + " ngày" }));
  const submit = dialog.getByRole("button", { name: "Tạo thực đơn " + count + " ngày" });
  fireEvent.click(submit);
  fireEvent.click(submit);
  expect(submit).toBeDisabled();
  expect(dialog.getByRole("button", { name: "Hủy" })).toBeDisabled();
  fireEvent.click(dialog.getByRole("button", { name: "Đóng" }));
  expect(screen.getByRole("dialog")).toBeVisible();
  expect(mealPlanService.generate).toHaveBeenCalledTimes(1);
  await act(async () => stop(new ApiError("Không đủ món phù hợp", 422)));
  expect(await dialog.findByText("Không đủ món phù hợp")).toBeVisible();
  expect(submit).toBeEnabled();
  expect(data.plans).toHaveLength(0);
});

const savedAnswer = { session_id: "s", message_id: "m", intent: "knowledge", answer: "Câu trả lời cũ",
  citations: [], warnings: [], history_saved: true };

it("rates a saved answer without sending a chat request and can undo a rating", async () => {
  const data = workspace();
  vi.mocked(rag.chat).mockResolvedValueOnce(savedAnswer);
  vi.mocked(rag.feedback).mockResolvedValue(undefined);
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  fireEvent.click(screen.getByText("Gợi ý chuẩn bị rau củ cho đầu tuần."));
  const actions = await screen.findByRole("group", { name: "Thao tác với câu trả lời" });
  const buttons = within(actions).getAllByRole("button");
  expect(buttons.map(button => button.getAttribute("aria-label"))).toEqual([
    "Hữu ích", "Chưa hữu ích", "Trả lời lại", "Sao chép",
  ]);
  const [like, dislike, retry] = buttons;
  fireEvent.click(like);
  await waitFor(() => expect(like).toHaveAttribute("aria-pressed", "true"));
  expect(rag.feedback).toHaveBeenCalledWith("s", "m", { rating: "helpful" });
  fireEvent.click(dislike);
  expect(retry).toBeDisabled();
  expect(screen.getByText("Gửi đánh giá")).toBeDisabled();
  fireEvent.click(screen.getByLabelText("Lạc đề"));
  fireEvent.click(screen.getByText("Hủy"));
  expect(rag.feedback).toHaveBeenCalledTimes(1);
  expect(like).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(dislike);
  fireEvent.click(screen.getByLabelText("Thiếu ý"));
  fireEvent.click(screen.getByText("Gửi đánh giá"));
  await waitFor(() => expect(dislike).toHaveAttribute("aria-pressed", "true"));
  expect(like).toHaveAttribute("aria-pressed", "false");
  expect(rag.feedback).toHaveBeenLastCalledWith("s", "m", { rating: "not_helpful", reason: "incomplete" });
  expect(data.conversations[0].messages.at(-1)?.feedback?.reason).toBe("incomplete");
  fireEvent.click(dislike);
  await waitFor(() => expect(dislike).toHaveAttribute("aria-pressed", "false"));
  expect(rag.feedback).toHaveBeenLastCalledWith("s", "m", { rating: null });
  expect(rag.chat).toHaveBeenCalledTimes(1);
  expect(data.conversations[0].messages).toHaveLength(2);
});

it("keeps a failed reason available for retry and applies late feedback only to its original conversation", async () => {
  const data = workspace();
  const minimize = vi.fn();
  vi.mocked(rag.chat).mockResolvedValueOnce(savedAnswer);
  let resolve!: () => void;
  vi.mocked(rag.feedback).mockRejectedValueOnce(new Error("offline")).mockReturnValueOnce(
    new Promise(done => { resolve = done; }),
  );
  render(<MemoryRouter><ChatPage mode="compact" onMinimize={minimize} /></MemoryRouter>);
  await waitFor(() => expect(rag.context).toHaveBeenCalled());
  fireEvent.change(screen.getByLabelText("Nhập câu hỏi"), { target: { value: "Chất xơ là gì?" } });
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  const dislike = await screen.findByLabelText("Chưa hữu ích");
  fireEvent.click(dislike);
  fireEvent.keyDown(screen.getByLabelText("Lạc đề"), { key: "Escape" });
  expect(screen.queryByText("Gửi đánh giá")).toBeNull();
  expect(minimize).not.toHaveBeenCalled();
  fireEvent.click(dislike);
  fireEvent.click(screen.getByLabelText("Lạc đề"));
  fireEvent.click(screen.getByText("Gửi đánh giá"));
  expect(await screen.findByText(/Chưa lưu được đánh giá/)).toBeVisible();
  expect(dislike).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByLabelText("Lạc đề")).toBeChecked();
  fireEvent.click(screen.getByText("Gửi đánh giá"));
  expect(screen.getByText("Gửi đánh giá")).toBeDisabled();
  fireEvent.click(screen.getByLabelText("Tạo hội thoại mới"));
  await act(async () => resolve());
  expect(screen.queryByText("Câu trả lời cũ")).toBeNull();
  expect(data.conversations[0].messages.at(-1)?.feedback?.reason).toBe("off_topic");
  expect(rag.chat).toHaveBeenCalledTimes(1);
});

it("copies the visible answer and regenerates separately without losing the draft or original rating", async () => {
  const data = workspace();
  const copy = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText: copy } });
  vi.mocked(rag.chat).mockResolvedValueOnce({ ...savedAnswer, clarification_question: "Bạn muốn biết thêm gì?" })
    .mockResolvedValueOnce({ ...savedAnswer, message_id: "m2", answer: "Nội dung mới" });
  vi.mocked(rag.feedback).mockResolvedValue(undefined);
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  const question = "Gợi ý chuẩn bị rau củ cho đầu tuần.";
  fireEvent.click(screen.getByText(question));
  fireEvent.click(await screen.findByLabelText("Sao chép"));
  expect(copy).toHaveBeenCalledWith("Câu trả lời cũ\n\nBạn muốn biết thêm gì?");
  fireEvent.click(screen.getByLabelText("Hữu ích"));
  await waitFor(() => expect(screen.getByLabelText("Trả lời lại")).toBeEnabled());
  fireEvent.change(screen.getByLabelText("Nhập câu hỏi"), { target: { value: "Đang soạn" } });
  fireEvent.click(screen.getByLabelText("Trả lời lại"));
  expect(await screen.findByText("Nội dung mới")).toBeVisible();
  expect(rag.chat).toHaveBeenCalledTimes(2);
  const retry = vi.mocked(rag.chat).mock.calls[1];
  expect([retry[0], retry[1], retry[5], retry[9]]).toEqual([question, "s", undefined, "m"]);
  expect(screen.getByLabelText("Nhập câu hỏi")).toHaveValue("Đang soạn");
  expect(data.conversations[0].messages[1].feedback?.rating).toBe("helpful");
  expect(data.conversations[0].messages.at(-1)?.feedback).toBeUndefined();
});

it("disables regeneration for meal operations even with a saved reply", async () => {
  workspace();
  vi.mocked(rag.chat).mockResolvedValueOnce({ ...savedAnswer, intent: "menu_request",
    meal_result: { view: "generate", pendingGeneration: { days: 1, date: "2030-12-22" } } });
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  fireEvent.click(screen.getByText("Gợi ý chuẩn bị rau củ cho đầu tuần."));
  const retry = await screen.findByLabelText("Trả lời lại");
  expect(retry).toBeDisabled();
  fireEvent.click(retry);
  expect(rag.chat).toHaveBeenCalledTimes(1);
  expect(mealPlanService.generate).not.toHaveBeenCalled();
  expect(mealPlanService.swap).not.toHaveBeenCalled();
});

it("starts a new conversation from the compact header and preserves the saved chat and plan", async () => {
  const data = workspace();
  vi.mocked(rag.chat).mockResolvedValueOnce({ session_id: "old-session", message_id: "m1", answer: "Câu trả lời cũ", citations: [], warnings: [], history_saved: true });
  const view = render(<MemoryRouter><ChatPage mode="compact" /></MemoryRouter>);
  const start = screen.getByRole("button", { name: "Tạo hội thoại mới" });
  expect(screen.queryByRole("button", { name: "Tùy chọn hội thoại" })).toBeNull();
  const composer = screen.getByLabelText("Nhập câu hỏi");
  const log = screen.getByRole("log");
  await waitFor(() => expect(rag.context).toHaveBeenCalledWith(data.plans[0].id));
  fireEvent.change(composer, { target: { value: "Chào" } });
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  expect(start).toBeDisabled();
  expect(await within(log).findByText("Câu trả lời cũ")).toBeVisible();
  expect(start).toBeEnabled();
  fireEvent.change(composer, { target: { value: "Câu hỏi đang soạn" } });
  fireEvent.click(start);
  expect(within(log).queryByText("Câu trả lời cũ")).not.toBeInTheDocument();
  expect(within(log).getByText("Bạn muốn tìm hiểu điều gì hôm nay?")).toBeVisible();
  expect(composer).toHaveValue("");
  expect(composer).toHaveFocus();
  expect(data.conversations).toHaveLength(1);
  expect(data.conversations[0].sessionId).toBe("old-session");
  view.rerender(<MemoryRouter><ChatPage mode="full" /></MemoryRouter>);
  openChatOptions();
  expect(screen.getByLabelText("Thực đơn muốn hỏi")).toHaveValue(data.plans[0].id);
  fireEvent.change(screen.getByLabelText("Chọn hội thoại đã lưu"), { target: { value: data.conversations[0].id } });
  expect(await within(log).findByText("Câu trả lời cũ")).toBeVisible();
});

it("shows only locked or completed meals on the matching plan version", () => {
  const { plans, foods } = workspace();
  const plan = plans[0];
  const [first, second, other] = plan.items;
  first.locked = true;
  first.name = "Món khóa";
  second.name = "Món đã ăn";
  other.name = "Món bình thường";
  const props = { plans, foods, completed: [`${plan.id}:${second.id}`] };
  const context = { plan_id: plan.id, plan_version: plan.version };
  const view = render(<ChatItemStatus {...props} result={{ context, itemStates: ["locked", "completed"] }} />);
  expect(screen.getByText(/Món khóa/)).toBeVisible();
  expect(screen.getByText(/Món đã ăn/)).toBeVisible();
  expect(screen.queryByText(/Món bình thường/)).toBeNull();
  view.rerender(<ChatItemStatus {...props} result={{ context: { ...context, plan_version: plan.version + 1 }, itemStates: ["locked"] }} />);
  expect(screen.queryByText(/Món khóa/)).toBeNull();
  expect(screen.getByText(/Không còn bản lịch/)).toBeVisible();
});

it("rejects a response that changes another row or repeats a generated plan", () => {
  const plan = workspace().plans[0];
  const [first, second] = plan.items;
  const changed = { ...plan, version: plan.version + 1, validationPassed: true, solverStatus: "FEASIBLE" as const,
    items: plan.items.map(item => item.id === first.id ? { ...item, servingMultiplier: 2 } : item).reverse() };
  expect(matchesMealChange(plan, changed, first.id, first.dishId, 2, "saved")).toBe(true);
  changed.items = changed.items.map(row => row.id === second.id ? { ...row, servingMultiplier: 3 } : row);
  expect(matchesMealChange(plan, changed, first.id, first.dishId, 2, "saved")).toBe(false);
  expect(matchesGeneration(Array(7).fill(plan), { date: plan.date, days: 7 }, plan.profileVersion)).toBe(false);
  expect(matchesGeneration([plan], { date: plan.date, days: 1 }, plan.profileVersion + 1)).toBe(false);
  const valid = (items: typeof plan.items) => matchesGeneration([{ ...plan, items }], { date: plan.date, days: 1 }, plan.profileVersion);
  expect(valid(plan.items)).toBe(true);
  expect(valid(plan.items.filter(item => item.meal !== "afternoon_snack"))).toBe(false);
  expect(valid([...plan.items, first])).toBe(false);
  expect(valid([{ ...first, servingMultiplier: 0 }, ...plan.items.slice(1)])).toBe(false);
});

it("restores an incomplete week after reload without reissuing generation", async () => {
  const data = workspace();
  data.plans = [{ ...data.plans[0], date: "2026-12-30" }];
  data.conversations = [{ id: "old", title: "Tuần qua năm", updatedAt: "2026-12-11T00:00:00Z", loaded: true,
    messages: [{ id: "request", role: "assistant", remoteId: "request", text: "Đã nhận", historySaved: true,
      mealResult: { view: "generate", autoCreate: true, generation: { date: "2026-12-28", days: 7 } } }] }];
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  fireEvent.click(screen.getByTitle("Tuần qua năm"));
  const days = await screen.findByRole("group", { name: "Ngày trong thực đơn" });
  expect(within(days).getAllByRole("button")).toHaveLength(7);
  expect(within(days).getAllByText(/Chưa có lịch/)).toHaveLength(6);
  expect(screen.getByText("Chọn ngày trống để tạo")).toBeVisible();
  expect(mealPlanService.generate).not.toHaveBeenCalled();
  expect(rag.confirmMeal).not.toHaveBeenCalled();
});

it("keeps partial text and the question on stream loss, accepts only one Enter retry", async () => {
  workspace();
  vi.mocked(rag.chat).mockImplementationOnce(async (...args) => {
    args[7]?.("Nội dung đang đọc");
    throw new ApiError("Mất kết nối", 0);
  }).mockResolvedValueOnce({ session_id: "retry", message_id: "only", answer: "Đã hoàn tất.", citations: [], warnings: [] });
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  const input = screen.getByLabelText("Nhập câu hỏi");
  fireEvent.change(input, { target: { value: "Câu hỏi mẫu" } });
  fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
  fireEvent.keyDown(input, { key: "Enter", isComposing: true });
  expect(rag.chat).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(await screen.findByText("Mất kết nối")).toBeVisible();
  expect(screen.getByText("Nội dung đang đọc")).toBeVisible();
  expect(input).toHaveValue("Câu hỏi mẫu");
  fireEvent.keyDown(input, { key: "Enter" });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(await screen.findByText("Đã hoàn tất.")).toBeVisible();
  expect(screen.queryByText("Nội dung đang đọc")).toBeNull();
  expect(rag.chat).toHaveBeenCalledTimes(2);
});

it("preserves a draft when a shortcut sends a different question", async () => {
  workspace();
  vi.mocked(rag.chat).mockResolvedValueOnce({ session_id: "qs", message_id: "short", answer: "Đây là gợi ý.", citations: [], warnings: [] });
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  const input = screen.getByLabelText("Nhập câu hỏi");
  fireEvent.change(input, { target: { value: "Đang soạn câu riêng" } });
  fireEvent.click(screen.getByText("Gợi ý chuẩn bị rau củ cho đầu tuần."));
  await screen.findByText("Đây là gợi ý.");
  expect(input).toHaveValue("Đang soạn câu riêng");
  expect(rag.chat).toHaveBeenCalledTimes(1);
});

it.each(["stop", "offline"])("keeps both questions when a new draft exists on %s", async mode => {
  workspace();
  let fail!: (reason: Error) => void;
  vi.mocked(rag.chat).mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  const input = screen.getByLabelText("Nhập câu hỏi");
  fireEvent.change(input, { target: { value: "Câu đầu đang gửi" } });
  fireEvent.keyDown(input, { key: "Enter" });
  fireEvent.change(input, { target: { value: "Nháp tiếp theo" } });
  if (mode === "stop") fireEvent.click(screen.getByLabelText("Dừng chờ phản hồi"));
  await act(async () => fail(new ApiError("Mất kết nối", 0)));
  expect(input).toHaveValue("Nháp tiếp theo");
  expect(within(screen.getByRole("log")).getByText("Câu đầu đang gửi")).toBeVisible();
  expect(rag.chat).toHaveBeenCalledTimes(1);
});

it("ignores a late auto-create after stop and allows a fresh message", async () => {
  workspace();
  let finish!: () => void;
  vi.mocked(rag.chat).mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve({ session_id: "old", message_id: "late", answer: "Đã nhận", citations: [], warnings: [],
      meal_result: { view: "generate", autoCreate: true, generation: { date: "2026-12-20", days: 1 } } });
  })).mockResolvedValueOnce({ session_id: "new", message_id: "fresh", answer: "Tin mới.", citations: [], warnings: [] });
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  const input = screen.getByLabelText("Nhập câu hỏi");
  fireEvent.change(input, { target: { value: "Tạo thực đơn" } });
  fireEvent.keyDown(input, { key: "Enter" });
  fireEvent.click(await screen.findByLabelText("Dừng chờ phản hồi"));
  expect(input).toHaveValue("Tạo thực đơn");
  fireEvent.keyDown(input, { key: "Enter" });
  expect(await screen.findByText("Tin mới.")).toBeVisible();
  await act(async () => finish());
  expect(mealPlanService.generate).not.toHaveBeenCalled();
  expect(screen.queryByText("Đã nhận")).toBeNull();
});

it("removes a pending meal editor immediately after an urgent response", async () => {
  const data = workspace();
  const plan = data.plans[0];
  vi.mocked(rag.chat).mockResolvedValueOnce({
    session_id: "session", message_id: "edit", answer: "Chọn món để xem trước.", citations: [], warnings: [],
    meal_result: { view: "swap", editor: {
      planId: plan.id, baseVersion: plan.version, itemIds: plan.items.map(i => i.id), instruction: "Đổi món",
    } },
  }).mockResolvedValueOnce({
    session_id: "session", message_id: "urgent", answer: "Gọi cấp cứu 115 ngay.", citations: [], warnings: [],
    meal_edit_cancelled: true,
  });
  render(<MemoryRouter initialEntries={[`/tro-ly?plan=${plan.id}`]}><ChatPage /></MemoryRouter>);
  await screen.findByText("Đã đọc thực đơn");
  fireEvent.change(screen.getByLabelText("Nhập câu hỏi"), { target: { value: "Đổi món bữa tối" } });
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  expect(await screen.findByLabelText("Đề xuất đổi món")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Nhập câu hỏi"), { target: { value: "Tình huống khẩn" } });
  await waitFor(() => expect(screen.getByLabelText("Gửi câu hỏi")).toBeEnabled());
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  expect(await screen.findByText("Gọi cấp cứu 115 ngay.")).toBeVisible();
  expect(screen.queryByLabelText("Đề xuất đổi món")).not.toBeInTheDocument();
  expect(mealPlanService.swap).not.toHaveBeenCalled();
});

it.each([
  ["gà", "Gà luộc lá chanh"],
  ["đậu phụ", "Đậu phụ luộc"],
])("takes %s through details, target selection, checked preview, receipt and reopened history", async (term, name) => {
  const data = workspace();
  data.profile = { ...data.profile, allergies: [], excludedFoods: [], confirmed: true, version: 1 };
  const base = data.foods[0];
  const duck = { ...base, id: "duck", name: "Thịt vịt om cà chua", meals: ["lunch" as const], ingredients: [], role: "PROTEIN_DISH" };
  const replacement = { ...duck, id: "replacement", name, ingredients: [{ id: "ingredient", name: term, grams: 100 }] };
  data.foods = [duck, replacement];
  data.disliked = term === "gà" ? [replacement.id] : [];
  const item = { id: "lunch", dishId: duck.id, name: duck.name, meal: "lunch" as const, servingMultiplier: 1, locked: false };
  const plan = { ...data.plans[0], id: "current", profileVersion: 1, items: [item], energyTolerancePct: 3,
    actualCholesterolMg: 185, actualTotalGl: 72 };
  data.plans = [plan];
  vi.stubGlobal("fetch", vi.fn(async () => Response.json([{
    dishId: replacement.id, itemId: item.id, amount: 1, portions: [1], nutrition: replacement.nutrition,
  }])));
  const changed = { ...plan, validationPassed: true, solverStatus: "FEASIBLE" as const, changeSignature: "signature",
    actualCholesterolMg: term === "gà" ? 142.5 : null, actualTotalGl: term === "gà" ? 68.4 : 0,
    items: [{ ...item, dishId: replacement.id, name: replacement.name }] };
  vi.mocked(rag.context).mockImplementation(async () => ({ dataMode: "http", plan: data.plans[0], profile: {} }));
  vi.mocked(rag.chat).mockResolvedValueOnce({
    session_id: "session", message_id: "catalog", answer: `Bạn có thể xem các món ${term} trong hệ thống bên dưới.`,
    history_saved: true, citations: [], warnings: [], dish_query: { terms: [term] },
  }).mockResolvedValueOnce({
    session_id: "session", message_id: "change", answer: `Chọn món ${term} để xem trước.`,
    history_saved: true, citations: [], warnings: [], meal_result: { view: "swap", context: { plan_id: plan.id },
      editor: { planId: plan.id, baseVersion: plan.version, itemIds: [item.id], instruction: `Đổi vịt sang ${term}`, preferredTerms: [replacement.name], replaceDish: true } },
  });
  vi.mocked(mealPlanService.previewSwap).mockResolvedValue(changed);
  vi.mocked(mealPlanService.swap).mockResolvedValue({ ...changed, version: plan.version + 1 });
  vi.mocked(rag.confirmMeal).mockResolvedValue(undefined);
  const chat = render(<MemoryRouter initialEntries={["/tro-ly?plan=current"]}><ChatPage /></MemoryRouter>);
  await screen.findByText("Đã đọc thực đơn");
  fireEvent.change(screen.getByLabelText("Nhập câu hỏi"), { target: { value: `Tìm món làm từ ${term} trong hệ thống.` } });
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  const viewDish = await screen.findByRole("button", { name: `Xem món ${replacement.name}` });
  expect(screen.queryByText(/\b(GI|GL)\b/)).toBeNull();
  fireEvent.click(viewDish);
  const detail = within(screen.getByRole("dialog", { name: "Chi tiết món ăn" }));
  expect(detail.getByText("GI").nextElementSibling).toHaveTextContent("—");
  expect(detail.queryByText(/\bGL\b/)).toBeNull();
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(screen.getByRole("button", { name: `Áp dụng ${name} vào thực đơn` })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: `Áp dụng ${replacement.name} vào thực đơn` }));
  const targets = within(screen.getByRole("dialog", { name: `Đưa ${replacement.name} vào thực đơn` }));
  fireEvent.click(targets.getByRole("button", { name: `Bữa trưa · ${duck.name}` }));
  const swap = within(await screen.findByRole("dialog", { name: "Đổi món · Bữa trưa" }));
  await waitFor(() => expect(swap.getByLabelText("Món thay thế")).toHaveValue(replacement.id));
  if (term === "gà") expect(swap.getByText(/Bạn đã đánh dấu không thích món này/)).toBeVisible();
  expect(vi.mocked(rag.chat).mock.calls[1][5]).toEqual({ itemId: item.id, action: "swap" });
  fireEvent.click(swap.getByRole("button", { name: "Xem trước thay đổi" }));
  await waitFor(() => expect(mealPlanService.previewSwap).toHaveBeenCalled());
  expect(await swap.findByText("Thay đổi dự kiến")).toBeVisible();
  expect(swap.getByText("Tổng dinh dưỡng sau thay đổi")).toBeVisible();
  expect(swap.getByText("Cholesterol").nextElementSibling).toHaveTextContent(term === "gà" ? /^142,5 mg$/ : /^Chưa có$/);
  expect(swap.getByText("GL").nextElementSibling).toHaveTextContent(term === "gà" ? /^68,4$/ : /^0$/);
  expect(swap.queryByText(/Khoảng cho phép/)).not.toBeInTheDocument();
  expect(swap.queryByText(/Khi bạn đổi món, hệ thống sẽ kiểm tra lại/)).not.toBeInTheDocument();
  expect(mealPlanService.swap).not.toHaveBeenCalled();
  fireEvent.click(swap.getByRole("button", { name: "Áp dụng thay đổi" }));
  expect(await screen.findByText(`Đã lưu ${replacement.name}, 1 suất.`)).toBeVisible();
  await waitFor(() => expect(rag.confirmMeal).toHaveBeenCalledWith("session", "change", {
    planId: plan.id, version: plan.version + 1, itemId: item.id,
  }));
  expect(data.plans[0].items[0].dishId).toBe(replacement.id);
  expect(data.disliked).toEqual(term === "gà" ? [replacement.id] : []);
  await screen.findByText("Đã đọc thực đơn");
  chat.unmount();
  const created_at = "2026-12-13T05:00:00Z";
  data.conversations = [{ id: "session", sessionId: "session", title: "Mở lại sau lưu", updatedAt: created_at, loaded: false, messages: [] }];
  vi.mocked(rag.sessions).mockResolvedValueOnce([{ id: "session", title: "Mở lại sau lưu", message_count: 2, created_at }]);
  // loadConversation calls the original module's history transport.
  vi.stubGlobal("fetch", vi.fn(async () => Response.json([{ id: "change", created_at, question: "Đổi món", response: {
    session_id: "session", message_id: "change", answer: `Đã lưu ${name}, 1 suất.`, citations: [], warnings: [],
    meal_edit_cancelled: true, meal_result: { view: "applied", context: { plan_id: plan.id, plan_version: plan.version + 1, item_id: item.id } },
  } }])));
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  fireEvent.click(await screen.findByTitle("Mở lại sau lưu"));
  await screen.findByText("Đã đọc thực đơn");
  openChatOptions();
  expect(screen.getByLabelText("Thực đơn muốn hỏi")).toHaveValue(plan.id);
  expect(screen.getByText(`Đã lưu ${name}, 1 suất.`)).toBeVisible();
  expect(screen.queryByLabelText("Xem trước đổi món")).toBeNull();
  expect(mealPlanService.swap).toHaveBeenCalledTimes(1);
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
  openChatOptions();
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
  openChatOptions();
  expect(screen.getByLabelText("Thực đơn muốn hỏi")).toHaveValue("11");
  await screen.findByText("Đã đọc thực đơn");
  ask("Bữa tối có gì?");
  await waitFor(() => expect(rag.chat).toHaveBeenCalledTimes(2));
  expect(vi.mocked(rag.chat).mock.calls.map(call => call[3])).toEqual(["13", "11"]);
  expect(vi.mocked(rag.chat).mock.calls[1][1]).toBe("session");
  expect(mealPlanService.generate).not.toHaveBeenCalled();
});

it.each([1, 7] as const)("confirms a %i-day chat draft using the inline button only once", async days => {
  const data = workspace();
  const draft = { date: "2026-12-12", days };
  const plans = Array.from({ length: days }, (_, offset) => ({
    ...data.plans[0], id: `created-${offset}`, date: `2026-12-${12 + offset}`, version: 1,
  }));
  data.plans = [];
  const command = days === 7 ? "Xác nhận tạo tuần" : "Xác nhận tạo ngày";
  vi.mocked(rag.chat).mockResolvedValueOnce({
    session_id: "draft-session", message_id: "draft", answer: `Nhắn “${command}” để lưu theo hồ sơ.`,
    citations: [], warnings: [], history_saved: true,
    meal_result: { view: "generate", pendingGeneration: draft },
  }).mockResolvedValueOnce({
    session_id: "draft-session", message_id: "confirmed", answer: "Đã nhận yêu cầu tạo thực đơn.",
    citations: [], warnings: [], history_saved: true,
    meal_result: { view: "generate", autoCreate: true, generation: draft },
  });
  vi.mocked(mealPlanService.generate).mockResolvedValueOnce(plans);
  vi.mocked(rag.context).mockResolvedValue({ dataMode: "http", plan: plans[0], profile: {} });
  vi.mocked(rag.confirmMeal).mockResolvedValue(undefined);
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Nhập câu hỏi"), { target: { value: `Tạo thực đơn ${days} ngày` } });
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  const confirm = await screen.findByRole("button", { name: command }, { timeout: 5000 });
  expect(screen.getByText(`Bấm “${command}” để lưu theo hồ sơ.`)).toBeVisible();
  expect(mealPlanService.generate).not.toHaveBeenCalled();
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  await waitFor(() => expect(rag.confirmMeal).toHaveBeenCalledWith("draft-session", "confirmed", expect.objectContaining({ planId: plans[0].id })));
  expect(rag.chat).toHaveBeenCalledTimes(2);
  expect(vi.mocked(rag.chat).mock.calls[1].slice(0, 2)).toEqual([command, "draft-session"]);
  expect(mealPlanService.generate).toHaveBeenCalledTimes(1);
  expect(mealPlanService.generate).toHaveBeenCalledWith(draft, data.profile.version, undefined, expect.any(AbortSignal));
  expect(screen.queryByRole("button", { name: command })).not.toBeInTheDocument();
});

it("offers confirmation only for the latest draft after the user changes the duration", async () => {
  workspace();
  vi.mocked(rag.chat).mockResolvedValueOnce({
    session_id: "draft-session", message_id: "day", answer: "Nhắn “Xác nhận tạo ngày” để lưu theo hồ sơ.",
    citations: [], warnings: [], history_saved: true,
    meal_result: { view: "generate", pendingGeneration: { date: "2026-12-12", days: 1 } },
  }).mockResolvedValueOnce({
    session_id: "draft-session", message_id: "week", answer: "Nhắn “Xác nhận tạo tuần” để lưu theo hồ sơ.",
    citations: [], warnings: [], history_saved: true,
    meal_result: { view: "generate", pendingGeneration: { date: "2026-12-12", days: 7 } },
  });
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  const input = screen.getByLabelText("Nhập câu hỏi");
  fireEvent.change(input, { target: { value: "Tạo thực đơn 1 ngày" } });
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  await screen.findByRole("button", { name: "Xác nhận tạo ngày" }, { timeout: 5000 });
  fireEvent.change(input, { target: { value: "Cho 7 ngày đi" } });
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  expect(await screen.findByRole("button", { name: "Xác nhận tạo tuần" }, { timeout: 5000 })).toBeEnabled();
  expect(screen.queryByRole("button", { name: "Xác nhận tạo ngày" })).not.toBeInTheDocument();
  expect(mealPlanService.generate).not.toHaveBeenCalled();
});

function createTomorrow(existing = true) {
  const data = workspace();
  const plan = { ...data.plans[0], id: "created", date: "2026-12-12", version: 1 };
  const dish = data.foods.find(food => food.id === plan.items[0].dishId)!;
  const extraDish = data.foods.find(food => food.id === "sua-chua")!;
  plan.items = [...plan.items, { id: "breakfast-extra", meal: "breakfast", dishId: extraDish.id, locked: false, servingMultiplier: 0.5 }];
  data.foods = data.foods.map(food => food.id === dish.id ? { ...food, image: "/api/food-images/NM_ST_001.webp" } : food);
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

it("retries the receipt without issuing another plan write", async () => {
  const { plan } = createTomorrow(false);
  vi.mocked(mealPlanService.generate).mockResolvedValueOnce([plan]);
  vi.mocked(rag.confirmMeal).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined);
  expect(await screen.findByText(/Chưa đồng bộ được biên nhận/)).toBeVisible();
  fireEvent.click(await screen.findByRole("button", { name: "Đồng bộ lại biên nhận" }, { timeout: 5000 }));
  await waitFor(() => expect(screen.queryByText("Đồng bộ lại biên nhận")).toBeNull());
  expect(rag.confirmMeal).toHaveBeenCalledTimes(2);
  expect(mealPlanService.generate).toHaveBeenCalledTimes(1);
});

it("reconciles a weekly conflict by showing all dates without claiming a new save", async () => {
  const data = workspace();
  data.profile.weightEnergy = { bmrKcal: 1500, maintenanceKcal: 2000, targetKcal: 2000 };
  vi.mocked(mealPlanService.generationOptions).mockResolvedValue({ ids: [], conflicts: {} });
  const plan = { ...data.plans[0], date: "2026-12-30" };
  vi.mocked(rag.chat).mockResolvedValueOnce({ session_id: "week", message_id: "week1", answer: "Đã nhận", citations: [], warnings: [],
    meal_result: { view: "generate", autoCreate: true, generation: { date: "2026-12-28", days: 7 } } });
  vi.mocked(mealPlanService.generate).mockRejectedValueOnce(new ApiError("Trùng ngày", 409));
  vi.mocked(mealPlanService.list).mockResolvedValueOnce([plan]);
  render(<MemoryRouter initialEntries={["/tro-ly?plan="]}><ChatPage /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Nhập câu hỏi"), { target: { value: "Xác nhận tạo tuần" } });
  fireEvent.click(screen.getByLabelText("Gửi câu hỏi"));
  const days = await screen.findByRole("group", { name: "Ngày trong thực đơn" }, { timeout: 5000 });
  expect(within(days).getAllByRole("button")).toHaveLength(7);
  expect(within(days).getAllByText(/Chưa có lịch/)).toHaveLength(6);
  const retry = await screen.findByRole("button", { name: "Chọn ngày trống để tạo" }, { timeout: 5000 });
  expect(retry).toBeEnabled();
  fireEvent.click(within(days).getAllByRole("button")[5]);
  fireEvent.click(retry);
  expect(await screen.findByLabelText("Ngày thực đơn")).toHaveValue("2027-01-02");
  expect(mealPlanService.generate).toHaveBeenCalledTimes(1);
  expect(rag.confirmMeal).not.toHaveBeenCalled();
});

it("creates tomorrow's menu and displays the dishes inline without a settings dialog", async () => {
  const { plan, dish, extraDish } = createTomorrow(false);
  vi.mocked(mealPlanService.generate).mockResolvedValue([plan]);
  const details = await screen.findByRole("button", { name: `Xem chi tiết ${dish.name}` }, { timeout: 3000 });
  expect(mealPlanService.generate).toHaveBeenCalledWith({
    date: plan.date, days: 1,
  }, 1, undefined, expect.any(AbortSignal));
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
  vi.mocked(mealPlanService.list).mockResolvedValue([]);

  fireEvent.click(retry);
  expect(await screen.findByRole("button", { name: `Xem chi tiết ${dish.name}` }, { timeout: 3000 })).toBeVisible();
  const [first, second] = vi.mocked(mealPlanService.generate).mock.calls;
  expect(first?.[0].date).toBe("2026-12-12");
  expect(second.slice(0, 3)).toEqual(first.slice(0, 3));
  expect(mealPlanService.generate).toHaveBeenCalledTimes(2);
  expect(rag.chat).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button", { name: "Thử lại cho 12/12" })).not.toBeInTheDocument();
});

it.each(["Kiểm tra lịch đã lưu", "Thử lại cho 12/12"])(
  "%s finds a day saved after the timeout without submitting generation again", async label => {
    vi.mocked(mealPlanService.generate).mockRejectedValueOnce(new ApiError("Hết thời gian chờ", 408));
    const { plan, dish } = createTomorrow(false);
    const action = await screen.findByRole("button", { name: label }, { timeout: 5000 });
    vi.mocked(mealPlanService.list).mockResolvedValueOnce([plan]);
    fireEvent.click(action);
    expect(await screen.findByRole("button", { name: `Xem chi tiết ${dish.name}` }, { timeout: 5000 })).toBeVisible();
    expect(mealPlanService.generate).toHaveBeenCalledTimes(1);
    expect(rag.confirmMeal).not.toHaveBeenCalled();
  },
);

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
  expect(screen.queryByLabelText("Sao chép")).toBeNull();
  const visibleText = streamedMessage?.querySelector(".message-text")?.textContent;
  expect(screen.queryByText(answer)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Nhãn dinh dưỡng/ })).not.toBeInTheDocument();
  await act(async () => finish());
  expect(screen.getByRole("log").querySelector(".chat-message.assistant")).toBe(streamedMessage);
  expect(streamedMessage?.querySelector(".message-text")?.textContent).toContain(visibleText);
  expect(await screen.findByText(answer)).toBeVisible();
  expect(await screen.findByRole("button", { name: /Nhãn dinh dưỡng/ })).toBeVisible();
  expect(await screen.findByLabelText("Sao chép")).toBeEnabled();
  expect(screen.getByLabelText("Hữu ích")).toBeDisabled();
  expect(screen.getByLabelText("Trả lời lại")).toBeDisabled();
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
