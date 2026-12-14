import { useEffect, useState, type DependencyList } from "react";
import { ApiError } from "../api/client";

/** Charge une ressource asynchrone, avec annulation au changement de dépendances. */
export function useAsync<T>(fn: (signal: AbortSignal) => Promise<T>, deps: DependencyList) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    fn(ctrl.signal)
      .then((d) => !ctrl.signal.aborted && setData(d))
      .catch((e) => !ctrl.signal.aborted && setError(e))
      .finally(() => !ctrl.signal.aborted && setLoading(false));
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  return { data, setData, error, loading, reload: () => setVersion((v) => v + 1) };
}

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · ThePromptVerse` : "ThePromptVerse";
  }, [title]);
}
