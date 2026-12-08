"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";

import {
  fetchAdminListingPage,
  type AdminListingDetail,
  type AdminQueueStatus,
} from "@/lib/api/adminModeration";
import { ApiError } from "@/lib/api/client";
import { moderationErrorMessage } from "@/lib/admin/moderationModel";
import {
  initialQueueState,
  queueDetailReconciled,
  queueItemRemoved,
  queueLoadFailed,
  queuePageLoaded,
  startLoadMore,
  startQueueLoad,
  type QueueState,
} from "@/lib/admin/moderationQueue";

type Action =
  | { type: "switch"; status: AdminQueueStatus }
  | { type: "start" }
  | { type: "moreStart" }
  | { type: "page"; page: Awaited<ReturnType<typeof fetchAdminListingPage>>; reset: boolean }
  | { type: "fail"; message: string; forbidden: boolean }
  | { type: "reconcile"; detail: AdminListingDetail }
  | { type: "remove"; listingId: string };

function reducer(state: QueueState, action: Action): QueueState {
  switch (action.type) {
    case "switch":
      return initialQueueState(action.status);
    case "start":
      return startQueueLoad(state);
    case "moreStart":
      return startLoadMore(state);
    case "page":
      return queuePageLoaded(state, action.page, { reset: action.reset });
    case "fail":
      return queueLoadFailed(state, action.message, action.forbidden);
    case "reconcile":
      return queueDetailReconciled(state, action.detail);
    case "remove":
      return queueItemRemoved(state, action.listingId);
    default:
      return state;
  }
}

/**
 * Cursor queue with a generation guard.
 *
 * Every tab switch/refresh increments the generation; late responses from an
 * older tab are dropped instead of overwriting the current list.
 */
export function useModerationQueue(status: AdminQueueStatus) {
  const [state, dispatch] = useReducer(reducer, status, initialQueueState);
  const generation = useRef(0);
  const stateRef = useRef(state);
  const controller = useRef<AbortController | null>(null);
  stateRef.current = state;

  const load = useCallback(
    async (mode: "first" | "more") => {
      const current = stateRef.current;
      if (mode === "more" && (current.nextCursor === null || current.loadingMore)) return;

      controller.current?.abort();
      const abort = new AbortController();
      controller.current = abort;
      const runGeneration = generation.current;

      dispatch({ type: mode === "more" ? "moreStart" : "start" });

      try {
        const page = await fetchAdminListingPage({
          status,
          ...(mode === "more" && current.nextCursor
            ? { cursor: current.nextCursor }
            : {}),
        });

        if (abort.signal.aborted || runGeneration !== generation.current) return;
        dispatch({ type: "page", page, reset: mode !== "more" });
      } catch (error) {
        if (abort.signal.aborted || runGeneration !== generation.current) return;
        dispatch({
          type: "fail",
          message: moderationErrorMessage(error),
          forbidden: error instanceof ApiError && error.status === 403,
        });
      }
    },
    [status],
  );

  useEffect(() => {
    generation.current += 1;
    dispatch({ type: "switch", status });
    void load("first");

    return () => {
      controller.current?.abort();
    };
  }, [status, load]);

  const refresh = useCallback(() => {
    generation.current += 1;
    dispatch({ type: "switch", status });
    void load("first");
  }, [status, load]);

  const loadMore = useCallback(() => {
    void load("more");
  }, [load]);

  const reconcile = useCallback(
    (detail: AdminListingDetail) => dispatch({ type: "reconcile", detail }),
    [],
  );

  const remove = useCallback(
    (listingId: string) => dispatch({ type: "remove", listingId }),
    [],
  );

  return { state, refresh, loadMore, reconcile, remove };
}
