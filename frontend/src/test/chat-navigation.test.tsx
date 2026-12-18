import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createDemoData } from "../data/seed";
import { activityService } from "../features/activity/services/activityService";
import { foodService } from "../features/catalog/services/foodService";
import { rag, type ChatResponse } from "../features/chatbot/services/chatService";
import { mealPlanService } from "../features/meals/services/mealPlanService";
import { profileService } from "../features/profile/services/profileService";
import { AppRouter } from "../routes/AppRouter";
import { UserDataProvider, useApp } from "../store/UserDataProvider";

vi.mock("../lib/config", () => ({ API_MODE: "api", RAG_ENABLED: true }));
const data = createDemoData();
const plan = { ...data.plans[0], id: "13", date: "2026-12-13" };
const reply = {
  session_id: "session-1", message_id: "first", answer: "Các món đã lưu", citations: [], warnings: [], history_saved: true,
};
beforeEach(() => {
  sessionStorage.setItem("nutriguide.user", JSON.stringify({ id: "one", name: "Minh" }));
  vi.spyOn(profileService, "get").mockResolvedValue(data.profile);
  vi.spyOn(foodService, "list").mockResolvedValue(data.foods);
  vi.spyOn(foodService, "preferences").mockResolvedValue({ favorites: [], disliked: [] });
  vi.spyOn(mealPlanService, "list").mockResolvedValue([plan]);
  vi.spyOn(mealPlanService, "capabilities").mockResolvedValue({
    generate: true, swap: true, favoriteRemoval: true, cookingTime: true, atomicVersions: true,
  });
  vi.spyOn(activityService, "getCheckIns").mockResolvedValue([]);
  vi.spyOn(activityService, "getShopping").mockResolvedValue([]);
  vi.spyOn(activityService, "pantry").mockResolvedValue([]);
  vi.spyOn(rag, "context").mockResolvedValue({ dataMode: "http", profile: {}, plan });
  vi.spyOn(rag, "sessions").mockResolvedValue([]);
  vi.spyOn(rag, "chat").mockResolvedValue(reply);
});
afterEach(() => vi.restoreAllMocks());

function Harness() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, user } = useApp();
  return <>
    <output data-testid="address">{location.pathname + location.search}</output>
    <button onClick={() => navigate("/mon-an?category=rau")}>Danh mục đã lọc</button>
    <button onClick={() => navigate("/tro-ly?plan=13")}>Hỏi về ngày 13</button>
    <button onClick={() => login({ ...user!, id: "two", name: "An" })}>Đổi tài khoản</button>
    <AppRouter />
  </>;
}
const launch = (path: string) => render(<MemoryRouter initialEntries={[path]}>
  <UserDataProvider><Harness /></UserDataProvider>
</MemoryRouter>);
const button = (name: string) => screen.getByRole("button", { name });
const input = () => screen.getByRole("textbox", { name: "Nhập câu hỏi" });
const type = (value: string) => fireEvent.change(input(), { target: { value } });
const send = (value: string) => { type(value); fireEvent.click(button("Gửi câu hỏi")); };

it("finishes one in-flight reply across routes, preserving the draft, history and follow-up session", async () => {
  let finishReply!: (value: ChatResponse) => void;
  let finishList!: (value: []) => void;
  vi.mocked(rag.sessions).mockImplementationOnce(() => new Promise(resolve => { finishList = resolve; }));
  vi.mocked(rag.chat).mockImplementationOnce(() => new Promise(resolve => { finishReply = resolve; }));
  launch("/tro-ly?plan=");
  expect(screen.queryByRole("checkbox", { name: "Lưu hội thoại" })).toBeNull();
  send("Thực đơn hôm nay có gì?");
  type("Bữa tối thì sao?");
  fireEvent.click(button("Danh mục đã lọc"));
  await screen.findByRole("heading", { name: "Danh mục món ăn" });
  expect(screen.queryByRole("log")).toBeNull();
  expect(vi.mocked(rag.chat).mock.calls[0][6]?.aborted).toBe(false);
  await act(async () => finishReply({ ...reply, meal_result: { view: "show", dataMode: "http",
    plan: { items: [] }, context: { plan_id: "13" } } }));
  await act(async () => finishList([]));
  fireEvent.click(button("Mở trợ lý dinh dưỡng"));
  expect(input()).toHaveValue("Bữa tối thì sao?");
  expect(input()).toHaveFocus();
  expect(within(screen.getByRole("log")).getByText(reply.answer)).toBeVisible();
  fireEvent.click(button("Tùy chọn hội thoại"));
  expect(screen.getByRole("combobox", { name: "Chọn hội thoại đã lưu" }))
    .toHaveDisplayValue(/^Thực đơn hôm nay có gì\? · \d{2}:\d{2} \d{2}[-/]\d{2}$/);
  expect(screen.getByLabelText("Thực đơn muốn hỏi")).toHaveValue("13");
  expect(screen.getByTestId("address")).toHaveTextContent("/mon-an?category=rau");
  fireEvent.click(button("Gửi câu hỏi"));
  await waitFor(() => expect(rag.chat).toHaveBeenCalledTimes(2));
  expect(vi.mocked(rag.chat).mock.calls.map(args => args.slice(0,4))).toEqual([
    ["Thực đơn hôm nay có gì?", undefined, true, undefined], ["Bữa tối thì sao?", "session-1", true, "13"],
  ]);
  type("Câu hỏi tiếp");
  fireEvent.keyDown(input(), { key: "Escape" });
  await waitFor(() => expect(button("Mở trợ lý dinh dưỡng")).toHaveFocus());
  fireEvent.click(button("Mở trợ lý dinh dưỡng"));
  fireEvent.click(screen.getByRole("link", { name: "Mở trang trợ lý" }));
  expect(input()).toHaveValue("Câu hỏi tiếp");
  expect(within(screen.getByRole("log")).getAllByText(reply.answer)).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "Mở trợ lý dinh dưỡng" })).toBeNull();
});

it("automatically saves in both views, honors a plan link and clears history on account change", async () => {
  launch("/mon-an");
  fireEvent.click(button("Mở trợ lý dinh dưỡng"));
  expect(screen.queryByRole("checkbox", { name: "Lưu hội thoại" })).toBeNull();
  send("Câu hỏi được lưu");
  await screen.findByText(reply.answer);
  expect(vi.mocked(rag.chat).mock.calls[0][2]).toBe(true);
  fireEvent.click(button("Hỏi về ngày 13"));
  expect(screen.getByLabelText("Thực đơn muốn hỏi")).toHaveValue("13");
  expect(within(screen.getByRole("log")).getByText("Câu hỏi được lưu")).toBeVisible();
  expect(screen.queryByText("Chưa có hội thoại đã lưu.")).toBeNull();
  expect(screen.queryByRole("checkbox", { name: "Lưu hội thoại" })).toBeNull();
  await screen.findByText(/Đang hỏi về thực đơn/);
  send("Câu hỏi tiếp ở chat lớn");
  await waitFor(() => expect(rag.chat).toHaveBeenCalledTimes(2));
  expect(vi.mocked(rag.chat).mock.calls[1].slice(1, 4)).toEqual(["session-1", true, "13"]);
  await waitFor(() => expect(within(screen.getByRole("log")).getAllByText(reply.answer)).toHaveLength(2));
  fireEvent.click(button("Đổi tài khoản"));
  await waitFor(() => expect(screen.queryByText("Câu hỏi được lưu")).toBeNull());
  expect(screen.queryAllByText(reply.answer)).toHaveLength(0);
  expect(screen.queryByRole("checkbox", { name: "Lưu hội thoại" })).toBeNull();
});

it("reopens a server-saved conversation after a fresh mount through the compact history selector", async () => {
  const app = launch("/tro-ly?plan=");
  send("Hỏi về bữa trưa");
  await screen.findByText(reply.answer);
  app.unmount();
  vi.mocked(rag.sessions).mockResolvedValue([{ id: reply.session_id, title: "Hỏi về bữa trưa", created_at: plan.date, message_count: 1 }]);
  vi.spyOn(rag, "history").mockResolvedValue([{ id: reply.message_id, question: "Hỏi về bữa trưa", response: reply, created_at: plan.date }]);
  launch("/mon-an");
  fireEvent.click(button("Mở trợ lý dinh dưỡng"));
  fireEvent.click(button("Tùy chọn hội thoại"));
  const select = screen.getByRole("combobox", { name: "Chọn hội thoại đã lưu" });
  await within(select).findByRole("option", { name: /^Hỏi về bữa trưa · \d{2}:\d{2} 13[-/]12$/ });
  fireEvent.change(select, { target: { value: reply.session_id } });
  expect(await within(screen.getByRole("log")).findByText(reply.answer)).toBeVisible();
  expect(rag.history).toHaveBeenCalledWith(reply.session_id);
});

it("links to a saved conversation by ID and restores it without sending a question", async () => {
  vi.mocked(rag.sessions).mockResolvedValue([
    { id: reply.session_id, title: "Hỏi về bữa trưa", created_at: plan.date, message_count: 1 },
  ]);
  vi.spyOn(rag, "history").mockResolvedValue([
    { id: reply.message_id, question: "Hỏi về bữa trưa", response: reply, created_at: plan.date },
  ]);
  const app = launch("/tro-ly?plan=");
  fireEvent.click(await screen.findByRole("button", { name: /^Hỏi về bữa trưa/ }));
  expect(await within(screen.getByRole("log")).findByText(reply.answer)).toBeVisible();
  const path = "/tro-ly?plan=&conversation=session-1";
  await waitFor(() => expect(screen.getByTestId("address").textContent).toBe(path));
  app.unmount();
  launch(path);
  expect(await within(screen.getByRole("log")).findByText(reply.answer)).toBeVisible();
  expect(rag.chat).not.toHaveBeenCalled();
});

it("shows a saving failure without claiming that the server retained the conversation", async () => {
  vi.mocked(rag.chat).mockResolvedValue({ ...reply, history_saved: false });
  launch("/tro-ly?plan=");
  send("Câu hỏi cần lưu");
  await screen.findByText("Chưa lưu được câu trả lời này vào lịch sử.");
  expect(vi.mocked(rag.chat).mock.calls[0][2]).toBe(true);
  expect(screen.getByText("Chưa có hội thoại đã lưu.")).toBeInTheDocument();
  expect(within(screen.getByRole("log")).getByText(reply.answer)).toBeVisible();
});
