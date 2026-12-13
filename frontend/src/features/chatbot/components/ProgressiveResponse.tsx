import {
  Children,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AssistantText } from "./AssistantText";

const RevealContext = createContext({ animate: false, onProgress: () => {} });

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () =>
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  );
  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!query) return;
    const change = () => setReduced(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  return reduced;
}

/** Pace buffered network chunks, keeping the same text when the final result arrives. */
function useRevealedText(text: string, animate: boolean) {
  const [visible, setVisible] = useState(animate ? "" : text);
  const current = useRef(visible);
  const target = useRef(text);
  const scheduled = useRef<number | null>(null);
  useLayoutEffect(() => {
    target.current = text;
    if (!animate) {
      if (scheduled.current !== null) cancelAnimationFrame(scheduled.current);
      scheduled.current = null;
      current.current = text;
      setVisible(text);
    }
  }, [text, animate]);
  useEffect(() => {
    return () => {
      if (scheduled.current !== null) cancelAnimationFrame(scheduled.current);
      scheduled.current = null;
    };
  }, []);
  useEffect(() => {
    if (!animate || current.current === text || scheduled.current !== null)
      return;
    let last: number | undefined;
    let credit = 0;
    const advance = (now: number) => {
      scheduled.current = null;
      const answer = target.current;
      // Generated menus and saved swaps can replace the acknowledgement.
      if (!answer.startsWith(current.current)) current.current = "";
      const remaining = Array.from(answer.slice(current.current.length));
      const rate = Math.max(125, Array.from(answer).length / 1.8);
      credit += ((now - (last ?? now)) / 1000) * rate;
      last = now;
      const count = Math.min(remaining.length, Math.floor(credit));
      credit -= count;
      current.current += remaining.slice(0, count).join("");
      setVisible(current.current);
      if (current.current !== answer)
        scheduled.current = requestAnimationFrame(advance);
    };
    scheduled.current = requestAnimationFrame(advance);
  }, [animate, text]);
  return animate && text.startsWith(visible) ? visible : animate ? "" : text;
}

/** Mount successive sections/rows so unrevealed content occupies no space. */
export function RevealSequence({ children }: { children: ReactNode }) {
  const { animate, onProgress } = useContext(RevealContext);
  const items = Children.toArray(children);
  const [count, setCount] = useState(1);
  useEffect(() => {
    if (!animate) {
      setCount(items.length);
      return;
    }
    if (count >= items.length) return;
    const timer = window.setTimeout(() => setCount((value) => value + 1), 90);
    return () => window.clearTimeout(timer);
  }, [animate, count, items.length]);
  useLayoutEffect(onProgress, [animate, count, items.length, onProgress]);
  return <>{animate ? items.slice(0, count) : items}</>;
}

export function ProgressiveResponse({
  text,
  animate,
  assistant = false,
  streaming = false,
  onProgress,
  children,
}: {
  text: string;
  animate: boolean;
  assistant?: boolean;
  streaming?: boolean;
  onProgress: () => void;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const enabled = animate && !reduced;
  const visible = useRevealedText(text, enabled);
  const typing = visible !== text || streaming;
  useLayoutEffect(onProgress, [visible, typing, onProgress]);
  return (
    <RevealContext.Provider value={{ animate: enabled, onProgress }}>
      <div className={`message-text${typing ? " message-revealing" : ""}`}>
        {assistant ? <AssistantText text={visible} complete={!typing} /> : visible}
      </div>
      {!typing && <RevealSequence key={text}>{children}</RevealSequence>}
    </RevealContext.Provider>
  );
}
