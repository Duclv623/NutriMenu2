import { expect, it, vi } from "vitest";
import { readChatStream } from "../features/chatbot/services/chatService";

const line = (event: unknown) =>
  new TextEncoder().encode(`${JSON.stringify(event)}\n`);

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
