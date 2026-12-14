import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  ProgressiveResponse,
  RevealSequence,
} from "../features/chatbot/components/ProgressiveResponse";

let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;
const progress = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  frames = new Map();
  nextFrame = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++nextFrame, callback);
    return nextFrame;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function frame(time: number) {
  act(() => {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach((callback) => callback(time));
  });
}

it("paces a complete buffered answer before mounting menu sections in order", () => {
  const answer = "Mình đã lên thực đơn với các món phù hợp cho bạn.";
  const view = render(
    <ProgressiveResponse text={answer} animate onProgress={progress}>
      <section>Bữa sáng</section>
      <section>Bữa trưa</section>
      <section>Bữa tối</section>
    </ProgressiveResponse>,
  );
  const text = view.container.querySelector(".message-text")!;
  expect(text).toBeEmptyDOMElement();
  frame(0);
  frame(32);
  expect(text.textContent!.length).toBeGreaterThan(0);
  expect(text.textContent!.length).toBeLessThan(answer.length);
  expect(answer.startsWith(text.textContent!)).toBe(true);
  expect(screen.queryByText("Bữa sáng")).toBeNull();
  frame(2000);
  expect(text).toHaveTextContent(answer);
  expect(screen.getByText("Bữa sáng")).toBeVisible();
  expect(screen.queryByText("Bữa trưa")).toBeNull();
  act(() => vi.advanceTimersByTime(90));
  expect(screen.getByText("Bữa trưa")).toBeVisible();
  expect(screen.queryByText("Bữa tối")).toBeNull();
  act(() => vi.advanceTimersByTime(90));
  expect(screen.getByText("Bữa tối")).toBeVisible();
  expect(progress).toHaveBeenCalled();
});

it("continues queued text across network bursts and the final result without restarting", () => {
  const first = "Hãy xem khẩu phần ghi trên nhãn.";
  const view = render(
    <ProgressiveResponse text={first} animate streaming onProgress={progress}>
      <button>Nguồn tham khảo</button>
    </ProgressiveResponse>,
  );
  frame(0);
  frame(64);
  const text = view.container.querySelector(".message-text")!;
  const prefix = text.textContent!;
  const answer = `${first} Sau đó đối chiếu năng lượng và chất xơ.`;
  view.rerender(
    <ProgressiveResponse text={answer} animate onProgress={progress}>
      <button>Nguồn tham khảo</button>
    </ProgressiveResponse>,
  );
  expect(view.container.querySelector(".message-text")).toBe(text);
  expect(text.textContent).toBe(prefix);
  frame(96);
  expect(text.textContent!.startsWith(prefix)).toBe(true);
  expect(text.textContent!.length).toBeGreaterThan(prefix.length);
  expect(text.textContent).not.toBe(answer);
  frame(2000);
  expect(text).toHaveTextContent(answer);
  expect(screen.getByRole("button", { name: "Nguồn tham khảo" })).toBeVisible();
});

it("continues when a new chunk arrives in the same render as the previous chunk finishes", () => {
  const content = (text: string) => (
    <ProgressiveResponse text={text} animate streaming onProgress={progress}>
      {null}
    </ProgressiveResponse>
  );
  const view = render(content("Bữa"));
  frame(0);
  act(() => {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach((callback) => callback(32));
    view.rerender(content("Bữa sáng có phở gà."));
  });
  expect(frames.size).toBe(1);
  frame(64);
  frame(2000);
  expect(screen.getByText("Bữa sáng có phở gà.")).toBeVisible();
});

it("reveals replacement suggestions individually and cancels pending work on unmount", () => {
  const view = render(
    <ProgressiveResponse text="" animate onProgress={progress}>
      <div>
        <RevealSequence>
          <button>Món thứ nhất</button>
          <button>Món thứ hai</button>
          <button>Món thứ ba</button>
        </RevealSequence>
      </div>
    </ProgressiveResponse>,
  );
  expect(screen.getByRole("button", { name: "Món thứ nhất" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Món thứ hai" })).toBeNull();
  act(() => vi.advanceTimersByTime(90));
  expect(screen.getByRole("button", { name: "Món thứ hai" })).toBeVisible();
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);

  const typing = render(
    <ProgressiveResponse text="Đang trả lời" animate onProgress={progress}>
      {null}
    </ProgressiveResponse>,
  );
  expect(frames.size).toBe(1);
  typing.unmount();
  expect(frames.size).toBe(0);
});

it("shows saved history immediately and does not replay when the chat is reopened", () => {
  const content = (animate: boolean) => (
    <ProgressiveResponse
      text="Câu trả lời đã lưu"
      animate={animate}
      onProgress={progress}
    >
      <section>Bữa sáng</section>
      <section>Bữa tối</section>
    </ProgressiveResponse>
  );
  const view = render(content(false));
  expect(screen.getByText("Câu trả lời đã lưu")).toBeVisible();
  expect(screen.getByText("Bữa tối")).toBeVisible();
  view.rerender(content(true));
  expect(screen.getByText("Câu trả lời đã lưu")).toBeVisible();
  expect(screen.getByText("Bữa tối")).toBeVisible();
  expect(frames.size).toBe(0);
});

it("respects reduced motion for both text and dish cards", () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  render(
    <ProgressiveResponse text="Thực đơn của bạn" animate onProgress={progress}>
      <section>Bữa sáng</section>
      <section>Bữa tối</section>
    </ProgressiveResponse>,
  );
  expect(screen.getByText("Thực đơn của bạn")).toBeVisible();
  expect(screen.getByText("Bữa tối")).toBeVisible();
  expect(frames.size).toBe(0);
});

it("displays comparison points with their numbers and citations, including while streaming", () => {
  const first = "Theo lượng bạn nêu:\n- Món A: 37,6 kcal [C1]";
  const content = (text: string, streaming: boolean, assistant = true) => (
    <ProgressiveResponse text={text} assistant={assistant} animate={false} streaming={streaming} onProgress={progress}>
      {null}
    </ProgressiveResponse>
  );
  const view = render(content(first, true));
  expect(screen.getByRole("listitem")).toHaveTextContent("Món A: 37,6 kcal [C1]");
  const reply = first + "\n\n- Món B: 41 kcal [C2]\n\nBạn muốn xem thêm món nào?";
  view.rerender(content(reply, false));
  expect(screen.getAllByRole("list")).toHaveLength(1);
  expect(screen.getAllByRole("listitem")[1]).toHaveTextContent("Món B: 41 kcal [C2]");
  expect(screen.getByText("Bạn muốn xem thêm món nào?").tagName).toBe("P");
  view.rerender(content(reply, false, false));
  expect(screen.queryByRole("list")).toBeNull();
});

it("breaks up long saved prose, keeps shared sources together and leaves short replies in prose", () => {
  const content = (text: string) => (
    <ProgressiveResponse text={text} assistant animate={false} onProgress={progress}>{null}</ProgressiveResponse>
  );
  const intro = "Bạn có thể đối chiếu hai lựa chọn theo cách chuẩn bị và lượng thực phẩm mà bạn định dùng.";
  const points = [
    "Với lựa chọn thứ nhất, hãy xem số liệu được ghi theo cả phần hay theo một lượng tham chiếu.",
    "Với lựa chọn thứ hai, hãy giữ cùng đơn vị khi so sánh để dễ đọc kết quả của từng món.",
  ];
  const prose = [intro, ...points].join(" ");
  const view = render(content(prose));
  expect(screen.getAllByRole("listitem").map(item => item.textContent)).toEqual(points);
  view.rerender(content(prose + " [C1]"));
  expect(screen.getAllByRole("listitem").map(item => item.textContent)).toEqual(points);
  expect(screen.getByRole("list").nextElementSibling).toHaveTextContent("[C1]");
  view.rerender(content("Chào bạn!"));
  expect(screen.queryByRole("list")).toBeNull();
});
