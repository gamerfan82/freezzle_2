"use client";

/**
 * One read-only catalog collection for a picker (P4-05.2).
 *
 * - `load === null` means the parent selection is still missing: the resource
 *   is `idle` and the dependent picker stays disabled.
 * - every parent change resets `data` immediately, so a picker can never show
 *   options that belong to the previous parent while the new request runs.
 * - a generation counter ignores responses that arrive after the parent changed
 *   or the component unmounted.
 * - failures surface as `status: "error"` with the original error; a successful
 *   empty response is `status: "ready"` with `data: []`.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type CatalogResourceStatus = "idle" | "loading" | "ready" | "error";

export interface CatalogResource<T> {
  status: CatalogResourceStatus;
  data: T[];
  error: Error | null;
  /** Invalidates the cached collection and requests it again. */
  retry: () => void;
}

interface ResourceState<T> {
  status: CatalogResourceStatus;
  data: T[];
  error: Error | null;
}

export function useCatalogResource<T>(
  load: (() => Promise<T[]>) | null,
  deps: readonly unknown[],
  onRetry?: () => void,
): CatalogResource<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ResourceState<T>>({
    status: load ? "loading" : "idle",
    data: [],
    error: null,
  });

  const generation = useRef(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  const dependencyKey = deps.map((value) => String(value)).join("|");

  useEffect(() => {
    const request = generation.current + 1;
    generation.current = request;

    const loader = loadRef.current;
    if (!loader) {
      setState({ status: "idle", data: [], error: null });
      return;
    }

    setState({ status: "loading", data: [], error: null });

    loader().then(
      (data) => {
        if (generation.current !== request) return;
        setState({ status: "ready", data, error: null });
      },
      (error: unknown) => {
        if (generation.current !== request) return;
        setState({
          status: "error",
          data: [],
          error: error instanceof Error ? error : new Error(String(error)),
        });
      },
    );

    return () => {
      // Anything still in flight for this run is now stale.
      generation.current += 1;
    };
  }, [dependencyKey, attempt]);

  const retry = useCallback(() => {
    onRetry?.();
    setAttempt((value) => value + 1);
  }, [onRetry]);

  return { status: state.status, data: state.data, error: state.error, retry };
}
