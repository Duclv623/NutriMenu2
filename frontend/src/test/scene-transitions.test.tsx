import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { usePageEntrance } from "../lib/usePageEntrance";
import { useSceneTransition } from "../lib/useSceneTransition";

const originalAnimate = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  "animate",
);
afterEach(() => {
  if (originalAnimate)
    Object.defineProperty(HTMLElement.prototype, "animate", originalAnimate);
  else delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
  vi.unstubAllGlobals();
});

function installMotion(reduced = false) {
  const animations: {
    finish: () => void;
    options: KeyframeAnimationOptions;
  }[] = [];
  vi.stubGlobal("matchMedia", () => ({
    matches: reduced,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  Object.defineProperty(HTMLElement.prototype, "animate", {
    configurable: true,
    value: (_frames: Keyframe[], options: KeyframeAnimationOptions) => {
      let finish!: () => void, reject!: (reason: Error) => void;
      const finished = new Promise<void>((resolve, fail) => {
        finish = resolve;
        reject = fail;
      });
      void finished.catch(() => {});
      animations.push({ finish, options });
      return { finished, cancel: () => reject(new Error("cancelled")) };
    },
  });
  return animations;
}

function Wizard({ onChange = () => {} }: { onChange?: () => void }) {
  const [step, setStep] = useState(1);
  const { ref, transition, moving } = useSceneTransition(step);
  return (
    <div ref={ref} inert={moving}>
      <h2>Bước {step}</h2>
      <button
        disabled={moving}
        onClick={() =>
          void transition(() => {
            onChange();
            setStep(step + 1);
          })
        }
      >
        Tiếp tục
      </button>
    </div>
  );
}

it("keeps the old step until its exit ends and prevents double advancement during the entrance", async () => {
  const animations = installMotion();
  const changed = vi.fn();
  render(<Wizard onChange={changed} />);
  const next = screen.getByRole("button", { name: "Tiếp tục" });
  fireEvent.click(next);
  fireEvent.click(next);
  expect(screen.getByRole("heading")).toHaveTextContent("Bước 1");
  expect(changed).not.toHaveBeenCalled();
  await act(async () =>
    animations.find((entry) => entry.options.fill === "forwards")!.finish(),
  );
  expect(screen.getByRole("heading")).toHaveTextContent("Bước 2");
  expect(next).toBeDisabled();
  fireEvent.click(next);
  expect(changed).toHaveBeenCalledTimes(1);
  await act(async () => animations.at(-1)!.finish());
  expect(next).toBeEnabled();
});

it("does not commit a stale step when the user leaves during the exit", async () => {
  installMotion();
  const changed = vi.fn();
  const { unmount } = render(<Wizard onChange={changed} />);
  fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
  await act(async () => unmount());
  expect(changed).not.toHaveBeenCalled();
});

it("changes steps immediately when reduced motion is requested", () => {
  const animations = installMotion(true);
  render(<Wizard />);
  fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
  expect(screen.getByRole("heading")).toHaveTextContent("Bước 2");
  expect(screen.getByRole("button")).toBeEnabled();
  expect(animations).toHaveLength(0);
});

it("animates a page that mounts after its data finishes loading", () => {
  const animations = installMotion();
  function DelayedPage() {
    const [ready, setReady] = useState(false);
    const ref = usePageEntrance("profile");
    return ready ? (
      <div ref={ref}>Hồ sơ</div>
    ) : (
      <button onClick={() => setReady(true)}>Tải xong</button>
    );
  }
  render(<DelayedPage />);
  expect(animations).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "Tải xong" }));
  expect(screen.getByText("Hồ sơ")).toBeInTheDocument();
  expect(animations).toHaveLength(1);
});
