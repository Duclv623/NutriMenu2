import { afterEach, expect, it, vi } from "vitest";
import { loadConversation, lookupChoices, rag, readChatStream } from "../features/chatbot/services/chatService";

afterEach(() => vi.unstubAllGlobals());

const line = (event: unknown) =>
  new TextEncoder().encode(`${JSON.stringify(event)}\n`);

it("submits only feedback, restores it from history and marks explicit read-only regeneration", async () => {
  const response = { session_id: "s", message_id: "m", answer: "Đã trả lời", intent: "knowledge",
    warnings: [], citations: [], history_saved: true };
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json([{ id: "m", question: "Chất xơ?", rating: "not_helpful",
      rating_reason: "off_topic", response, created_at: "2030-01-01" }]))
    .mockResolvedValueOnce(Response.json({ ...response, message_id: "m2" }));
  vi.stubGlobal("fetch", fetch);
  await rag.feedback("s", "m", { rating: "not_helpful", reason: "off_topic" });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toBe("/api/chatbot/sessions/s/messages/m/feedback");
  expect(fetch.mock.calls[0][1].method).toBe("PUT");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ rating: "not_helpful", reason: "off_topic" });
  const chat = await loadConversation("s");
  expect(chat.messages[1]).toMatchObject({ canRegenerate: true,
    feedback: { rating: "not_helpful", reason: "off_topic" } });
  await rag.chat("Chất xơ?", "s", true, undefined, undefined, undefined, undefined, undefined, undefined, "m");
  expect(JSON.parse(fetch.mock.calls[2][1].body)).toMatchObject({
    session_id: "s", regenerate_of: "m", inline_meal_generation: false,
  });
});

it("offers current catalog choices separately from reference food choices", () => {
  const reply = { session_id: "s", message_id: "m", answer: "Chọn món", citations: [], warnings: [] };
  expect(lookupChoices({ ...reply, catalog_result: { candidates: [{ id: 123, name: "Phở bò chín (NM_CO_001)" }] } }))
    .toEqual([{ id: "123", name: "Phở bò chín (NM_CO_001)" }]);
  expect(lookupChoices({ ...reply, food_result: { unresolved: [{ candidates: [{ id: "usda:168878", name: "Cơm trắng" }] }] } }))
    .toEqual([{ id: "usda:168878", name: "Cơm trắng" }]);
});

it("keeps old meal actions cancelled after reopening history and allows a new editor", async () => {
  const reply = { session_id: "session", answer: "Xem trước", citations: [], warnings: [] };
  const editor = { planId: "plan", baseVersion: 1, itemIds: ["item"], instruction: "Đổi món" };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([
    { id: "old", question: "Đổi món", created_at: "2030-01-01", response: {
      ...reply, message_id: "old", dish_query: { terms: ["gà"] }, meal_result: { editor },
    } },
    { id: "urgent", question: "Tình huống khẩn", created_at: "2030-01-02", response: {
      ...reply, message_id: "urgent", answer: "Gọi 115", meal_edit_cancelled: true,
    } },
    { id: "new", question: "Yêu cầu mới", created_at: "2030-01-03", response: {
      ...reply, message_id: "new", meal_result: { editor },
    } },
  ])));
  const chat = await loadConversation("session");
  expect(chat.messages[1].mealResult?.editor).toBeUndefined();
  expect(chat.messages[1].dishQuery).toBeUndefined();
  expect(chat.messages[3].text).toBe("Gọi 115");
  expect(chat.messages[5].mealResult?.editor).toEqual(editor);
});

it("prepends earlier turns under the original title and keeps cancelled proposals disabled", async () => {
  const response = { session_id: "s", message_id: "m", answer: "Đã đọc", warnings: [], citations: [] };
  const turns = Array.from({ length: 50 }, (_, i) => ({ id: String(i + 2), question: String(i + 2),
    created_at: "2026-12-13", response: { ...response, meal_edit_cancelled: i === 1 } }));
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(turns)).mockResolvedValueOnce(Response.json([
    { id: "1", question: "Mở đầu", created_at: "2026-12-01", response: { ...response,
      meal_result: { editor: { planId: "old" } }, dish_query: { terms: ["gà"] } } },
  ]));
  vi.stubGlobal("fetch", fetch);
  const recent = await loadConversation("s", { id: "s", title: "Mở đầu", updatedAt: "", messages: [] });
  expect(recent.beforeTurn).toBe("2");
  expect(recent.title).toBe("Mở đầu");
  const all = await loadConversation("s", recent);
  expect(String(fetch.mock.calls[1][0])).toContain("?before=2");
  expect(all.messages).toHaveLength(102);
  expect(all.messages[0].text).toBe("Mở đầu");
  expect(all.messages[1].mealResult?.editor).toBeUndefined();
  expect(all.messages[1].dishQuery).toBeUndefined();
  expect(all.beforeTurn).toBeUndefined();
});

it("requests live progress and ignores unknown stages and events after the result", async () => {
  const result = { message_id: "done", answer: "Đã kiểm tra" };
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const stage of ["retrieving", "other", "drafting", "checking", "revising", "checking"])
        controller.enqueue(line({ type: "progress", stage }));
      controller.enqueue(line({ type: "result", response: result }));
      controller.enqueue(line({ type: "progress", stage: "drafting" }));
      controller.close();
    },
  });
  const fetch = vi.fn().mockResolvedValue(
    new Response(body, { headers: { "Content-Type": "application/x-ndjson" } }),
  );
  vi.stubGlobal("fetch", fetch);
  const stages: string[] = [];
  const delta = vi.fn();
  const reply = await rag.chat(
    "Chất xơ là gì?", undefined, true, undefined, undefined, undefined, undefined,
    delta, undefined, undefined, (stage) => stages.push(stage),
  );
  expect(fetch.mock.calls[0][1].headers.Accept).toBe("application/x-ndjson; progress=1");
  expect(stages).toEqual(["retrieving", "drafting", "checking", "revising", "checking"]);
  expect(delta).not.toHaveBeenCalled();
  expect(reply).toEqual(result);
});

it("delivers text across UTF-8 and line boundaries before the final event", async () => {
  let stream!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      stream = controller;
    },
  });
  const delta = vi.fn();
  const answer = readChatStream(
    new Response(body, { headers: { "Content-Type": "application/x-ndjson" } }),
    delta,
  );
  const bytes = line({ type: "delta", text: "Đã đọc" });
  const split = bytes.indexOf(0xc4) + 1;
  stream.enqueue(bytes.slice(0, split));
  stream.enqueue(bytes.slice(split));
  await vi.waitFor(() =>
    expect(delta).toHaveBeenCalledExactlyOnceWith("Đã đọc"),
  );
  const result = { message_id: "1", answer: "Đã đọc" };
  stream.enqueue(line({ type: "result", response: result }));
  stream.close();
  await expect(answer).resolves.toEqual(result);
});

it("clears a partial reply before the fallback starts and keeps a single final answer", async () => {
  const result = { message_id: "saved", answer: "Trả lời lại. [C2]" };
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(line({ type: "delta", text: "Một phần. [C1]" }));
      controller.enqueue(line({ type: "reset_draft" }));
      controller.enqueue(line({ type: "delta", text: "Trả lời lại." }));
      controller.enqueue(line({ type: "delta", text: " [C2]" }));
      controller.enqueue(line({ type: "result", response: result }));
      controller.enqueue(line({ type: "reset_draft" }));
      controller.close();
    },
  });
  const fetch = vi.fn().mockResolvedValue(
    new Response(body, { headers: { "Content-Type": "application/x-ndjson" } }),
  );
  vi.stubGlobal("fetch", fetch);
  let visible = "";
  const reset = vi.fn(() => { visible = ""; });
  const answer = await rag.chat(
    "Chất xơ là gì?", undefined, true, undefined, undefined, undefined, undefined,
    (delta) => { visible += delta; }, reset,
  );
  expect(reset).toHaveBeenCalledTimes(1);
  expect(visible).toBe(result.answer);
  expect(answer).toEqual(result);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("rejects an interrupted stream without treating its partial text as a saved reply", async () => {
  const delta = vi.fn();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(line({ type: "delta", text: "Một phần" }));
      controller.close();
    },
  });
  const answer = readChatStream(
    new Response(body, { headers: { "Content-Type": "application/x-ndjson" } }),
    delta,
  );
  await expect(answer).rejects.toMatchObject({ status: 502 });
  expect(delta).toHaveBeenCalledExactlyOnceWith("Một phần");
});

it("requests history saving by default for ordinary chat requests", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ message_id: "saved", history_saved: true }));
  vi.stubGlobal("fetch", fetch);
  await rag.chat("Hôm nay nên ăn gì?");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ save_history: true });
});

it("keeps saving enabled when streaming falls back to ordinary chat", async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({}, { status: 404 }))
    .mockResolvedValueOnce(Response.json({ message_id: "saved", history_saved: true }));
  vi.stubGlobal("fetch", fetch);
  await rag.chat("Hôm nay nên ăn gì?", undefined, undefined, undefined, undefined, undefined, undefined, vi.fn());
  expect(fetch).toHaveBeenCalledTimes(2);
  for (const [, options] of fetch.mock.calls)
    expect(JSON.parse(options.body)).toMatchObject({ save_history: true });
});
