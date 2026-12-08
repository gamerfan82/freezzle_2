/**
 * Authenticated admin media previews (P4-09.2).
 *
 * The admin file route requires a bearer token, so an `<img src>` pointing at
 * `media.url` would receive 401. Every preview is therefore fetched through the
 * API client and exposed as a Blob URL.
 *
 * One in-flight fetch per media id, at most two concurrent image requests, and
 * the URL is revoked when the last consumer releases it. Nothing is persisted.
 */
import { fetchAdminMediaBlob } from "../api/adminModeration";

const MAX_CONCURRENT = 2;

/**
 * Slots are reservations, not a counter of running fetches: a released slot is
 * handed directly to the next waiter. `active` already counts that waiter, so
 * no other caller can claim the same slot before the waiter resumes.
 */
let active = 0;

interface Waiter {
  resolve: () => void;
  reject: (error: unknown) => void;
  signal: AbortSignal;
  onAbort: () => void;
}

const waiting: Waiter[] = [];

function abortError(): DOMException {
  return new DOMException("The preview request was cancelled", "AbortError");
}

function acquireSlot(signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(abortError());

  if (active < MAX_CONCURRENT) {
    active += 1;
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    const waiter: Waiter = {
      resolve: () => {
        signal.removeEventListener("abort", waiter.onAbort);
        resolve();
      },
      reject,
      signal,
      onAbort: () => {
        const index = waiting.indexOf(waiter);
        if (index >= 0) waiting.splice(index, 1);
        reject(abortError());
      },
    };

    signal.addEventListener("abort", waiter.onAbort, { once: true });
    waiting.push(waiter);

    // The signal may have aborted between the check above and this listener.
    if (signal.aborted) waiter.onAbort();
  });
}

function releaseSlot(): void {
  const next = waiting.shift();
  if (next) {
    // Transfer the slot: `active` stays unchanged for the new holder.
    next.resolve();
    return;
  }

  active = Math.max(0, active - 1);
}

interface Entry {
  refs: number;
  promise: Promise<string>;
  controller: AbortController;
  objectUrl: string | null;
}

const entries = new Map<string, Entry>();

function startFetch(mediaId: string, entry: Entry): void {
  entry.promise = (async () => {
    let acquired = false;
    try {
      await acquireSlot(entry.controller.signal);
      acquired = true;

      if (entry.controller.signal.aborted) throw abortError();

      const { blob } = await fetchAdminMediaBlob(mediaId, entry.controller.signal);

      if (entry.controller.signal.aborted) throw abortError();

      const objectUrl = URL.createObjectURL(blob);

      // The final consumer may have released (and deleted the entry) while the
      // response was being decoded. Never leak a URL created after that point.
      if (entry.controller.signal.aborted) {
        URL.revokeObjectURL(objectUrl);
        throw abortError();
      }

      entry.objectUrl = objectUrl;
      return objectUrl;
    } finally {
      // A waiter that aborted before acquiring never owns a slot.
      if (acquired) releaseSlot();
    }
  })();
}

export interface MediaObjectUrlLease {
  promise: Promise<string>;
  release: () => void;
}

/**
 * Acquires a preview URL for one media id.
 *
 * Call `release()` exactly once when the consumer unmounts; that aborts an
 * in-flight request and revokes the Blob URL after the last reference.
 */
export function acquireMediaObjectUrl(mediaId: string): MediaObjectUrlLease {
  let entry = entries.get(mediaId);

  if (!entry) {
    const created: Entry = {
      refs: 0,
      controller: new AbortController(),
      objectUrl: null,
      promise: Promise.resolve(""),
    };
    startFetch(mediaId, created);
    entry = created;
    entries.set(mediaId, entry);
  }

  entry.refs += 1;
  let released = false;

  return {
    promise: entry.promise,
    release: () => {
      if (released) return;
      released = true;

      const current = entries.get(mediaId);
      if (!current) return;

      current.refs -= 1;
      if (current.refs > 0) return;

      current.controller.abort();
      if (current.objectUrl) URL.revokeObjectURL(current.objectUrl);
      entries.delete(mediaId);
    },
  };
}

/** Test-only: cancels everything and revokes any outstanding URLs. */
export function clearMediaObjectUrls(): void {
  for (const waiter of waiting.splice(0)) {
    waiter.signal.removeEventListener("abort", waiter.onAbort);
    waiter.reject(abortError());
  }
  for (const [id, entry] of entries) {
    entry.controller.abort();
    if (entry.objectUrl) URL.revokeObjectURL(entry.objectUrl);
    entries.delete(id);
  }
  active = 0;
}
