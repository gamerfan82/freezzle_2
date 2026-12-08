/**
 * Queue state for server-backed moderation (P4-09.2).
 *
 * Keyset pagination is a moving window, not a snapshot: pages are appended by
 * id, and a refresh deliberately resets to the first page. Every transition is
 * pure so the stale-generation and reconciliation rules can be tested without
 * a browser.
 */
import type {
  AdminListingDetail,
  AdminListingPage,
  AdminListingSummary,
  AdminQueueStatus,
} from "../api/adminModeration";

export type QueuePhase = "loading" | "ready" | "error";

export interface QueueState {
  status: AdminQueueStatus;
  items: AdminListingSummary[];
  nextCursor: string | null;
  phase: QueuePhase;
  loadingMore: boolean;
  error: string | null;
  /** The backend answered 403 for this queue request. */
  forbidden: boolean;
  refreshedAt: string | null;
}

export function initialQueueState(status: AdminQueueStatus): QueueState {
  return {
    status,
    items: [],
    nextCursor: null,
    phase: "loading",
    loadingMore: false,
    error: null,
    forbidden: false,
    refreshedAt: null,
  };
}

export function startQueueLoad(state: QueueState): QueueState {
  return {
    ...state,
    phase: state.items.length > 0 ? state.phase : "loading",
    loadingMore: false,
    error: null,
    forbidden: false,
  };
}

export function startLoadMore(state: QueueState): QueueState {
  if (state.nextCursor === null || state.loadingMore) return state;
  return { ...state, loadingMore: true, error: null };
}

function mergeItems(
  existing: readonly AdminListingSummary[],
  incoming: readonly AdminListingSummary[],
): AdminListingSummary[] {
  const seen = new Set(existing.map((item) => item.id));
  return [...existing, ...incoming.filter((item) => !seen.has(item.id))];
}

export function queuePageLoaded(
  state: QueueState,
  page: AdminListingPage,
  options: { reset: boolean },
): QueueState {
  return {
    ...state,
    items: options.reset ? mergeItems([], page.items) : mergeItems(state.items, page.items),
    nextCursor: page.nextCursor,
    phase: "ready",
    loadingMore: false,
    error: null,
    forbidden: false,
    refreshedAt: options.reset ? new Date().toISOString() : state.refreshedAt,
  };
}

export function queueLoadFailed(
  state: QueueState,
  message: string,
  forbidden = false,
): QueueState {
  return {
    ...state,
    phase: state.items.length > 0 ? state.phase : "error",
    loadingMore: false,
    error: message,
    forbidden,
  };
}

/** Applies an authoritative detail response to the current queue page. */
export function queueDetailReconciled(
  state: QueueState,
  detail: AdminListingDetail,
): QueueState {
  const items = state.items.filter((item) => item.id !== detail.id);
  if (detail.status !== state.status) {
    return { ...state, items };
  }

  return {
    ...state,
    items: [{ ...detail }, ...items],
  };
}

export function queueItemRemoved(state: QueueState, listingId: string): QueueState {
  return { ...state, items: state.items.filter((item) => item.id !== listingId) };
}

export function hasPendingMedia(item: AdminListingSummary): boolean {
  return item.media.pending > 0;
}
