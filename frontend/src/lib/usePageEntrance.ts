import { useLayoutEffect, useRef } from "react";

export function usePageEntrance(page: string | boolean, enabled = true) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!enabled || !element?.animate) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return;

    const animation = element.animate(
      [
        { opacity: 0.4, transform: "translateY(8px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 240, easing: "cubic-bezier(0.2, 0.65, 0.3, 1)" },
    );
    const stopMotion = () => {
      if (motion.matches) animation.cancel();
    };
    motion.addEventListener("change", stopMotion);
    return () => {
      animation.cancel();
      motion.removeEventListener("change", stopMotion);
    };
  }, [page, enabled]);

  return ref;
}
