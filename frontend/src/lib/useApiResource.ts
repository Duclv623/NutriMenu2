import { useEffect, useState } from "react";

type State<T> = { data?: T; error?: string };

// A new query hides the old result immediately, even before effect cleanup runs.
export function useApiResource<T>(load: ((signal: AbortSignal) => Promise<T>) | null) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<State<T> & { load: typeof load; revision: number }>();
  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    const { signal } = controller;
    void load(signal).then(
      data => { if (!signal.aborted) setState({ data, load, revision }); },
      error => { if (!signal.aborted) setState({ error: error.message, load, revision }); },
    );
    return () => controller.abort();
  }, [load, revision]);
  const active = state && state.load === load && state.revision === revision ? state : undefined;
  return { data: active?.data, error: active?.error, retry: () => setRevision(n => n + 1) };
}
