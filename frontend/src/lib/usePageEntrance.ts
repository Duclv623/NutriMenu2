import { useCallback } from "react";

export function animateEntrance(element: HTMLElement, x = 0) {
  if (!element.animate) return;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches) return;
  const animation = element.animate(
    [
      { opacity: 0, transform: x ? `translateX(${x}px)` : "translateY(12px)" },
      { opacity: 1, transform: "none" },
    ],
    { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  );
  const stopMotion = () => {
    if (motion.matches) animation.cancel();
  };
  motion.addEventListener("change", stopMotion);
  return {
    animation,
    dispose() {
      animation.cancel();
      motion.removeEventListener("change", stopMotion);
    },
  };
}

export function usePageEntrance(
  page: string | boolean | number,
  enabled = true,
) {
  // Callback refs also run when asynchronous data mounts the page later.
  return useCallback(
    (element: HTMLDivElement | null) => {
      if (!element || !enabled) return;
      const entrance = animateEntrance(element);
      return () => entrance?.dispose();
    },
    [page, enabled],
  );
}
