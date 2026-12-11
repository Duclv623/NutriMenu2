import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { animateEntrance } from "./usePageEntrance";

export function useSceneTransition<T extends HTMLElement = HTMLDivElement>(
  scene: string | number,
  enabled = true,
  axis: "x" | "y" = "x",
) {
  const element = useRef<T | null>(null);
  const entrance = useRef<ReturnType<typeof animateEntrance>>(undefined);
  const outgoing = useRef<Animation | null>(null);
  const resize = useRef<Animation | null>(null);
  const direction = useRef(0);
  const locked = useRef(false);
  const [moving, setMoving] = useState(false);

  const ref = useCallback(
    (node: T | null) => {
      element.current = node;
      if (!node) return;
      const incoming = enabled
        ? animateEntrance(node, axis === "x" ? direction.current * 20 : 0)
        : undefined;
      entrance.current = incoming;
      return () => {
        if (element.current === node) element.current = null;
        incoming?.dispose();
      };
    },
    [scene, enabled, axis],
  );

  useEffect(
    () => () => {
      outgoing.current?.cancel();
      resize.current?.cancel();
    },
    [],
  );

  async function transition(commit: () => void, nextDirection = 1) {
    if (locked.current) return;
    const node = element.current;
    if (!node) return;
    if (
      !enabled ||
      !node.animate ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      flushSync(commit);
      return;
    }

    locked.current = true;
    direction.current = nextDirection;
    setMoving(true);
    const previousHeight = node.offsetHeight;
    const currentStyle = getComputedStyle(node);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const exit = node.animate(
      [
        { opacity: currentStyle.opacity, transform: currentStyle.transform },
        {
          opacity: 0,
          transform:
            axis === "x"
              ? `translateX(${-nextDirection * 14}px)`
              : "translateY(-8px)",
        },
      ],
      { duration: 150, easing: "ease-in", fill: "forwards" },
    );
    outgoing.current = exit;
    const stopMotion = () => {
      if (motion.matches) {
        exit.cancel();
        resize.current?.cancel();
      }
    };
    motion.addEventListener("change", stopMotion);
    try {
      await exit.finished.catch(() => {});
      // Navigating away while the exit runs must not commit an old action.
      if (element.current !== node) return;
      flushSync(commit);
      exit.cancel();
      if (element.current !== node) return;
      const nextHeight = node.offsetHeight;
      if (!motion.matches && Math.abs(previousHeight - nextHeight) > 1) {
        resize.current = node.animate(
          [
            { height: `${previousHeight}px`, overflow: "clip" },
            { height: `${nextHeight}px`, overflow: "clip" },
          ],
          { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
      }
      await Promise.allSettled([
        entrance.current?.animation.finished,
        resize.current?.finished,
      ]);
    } finally {
      exit.cancel();
      motion.removeEventListener("change", stopMotion);
      locked.current = false;
      if (element.current) setMoving(false);
    }
  }

  return { ref, transition, moving };
}
