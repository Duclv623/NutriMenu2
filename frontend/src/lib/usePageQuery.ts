import { useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

type Changes = Record<string, string | number | null>;

// Patch only the current view's keys so links keep their date, plan and filters.
export function usePageQuery(localOnly = false) {
  const [urlParams, setParams] = useSearchParams();
  // The floating assistant must not replace the page underneath it.
  const [local, setLocal] = useState(() => new URLSearchParams());
  const params = localOnly ? local : urlParams;
  const location = useLocation();
  const navigate = useNavigate();

  function change(values: Changes, mode: "push" | "replace" | "close" = "push") {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (value === null || value === "") next.delete(key);
      else next.set(key, String(value));
    }
    if (next.toString() === params.toString()) return;
    if (localOnly) return setLocal(next);
    // Closing a dialog reached by a direct link must stay on this page.
    if (mode === "close" && location.state?.previousQuery === next.toString()) {
      navigate(-1);
      return;
    }
    setParams(next, {
      replace: mode !== "push",
      state: mode === "push" ? { previousQuery: params.toString() } : location.state,
      preventScrollReset: true,
    });
  }

  return { params, change };
}

export function queryChoice<T extends string>(value: string | null, choices: readonly T[], fallback: T): T {
  return choices.find(choice => choice === value) ?? fallback;
}

export function queryNumber(value: string | null, max: number, fallback = 1) {
  const n = Number(value);
  return value && /^[1-9]\d*$/.test(value) && n <= max ? n : fallback;
}
