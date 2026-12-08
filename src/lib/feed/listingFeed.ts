/**
 * Cursor pagination state for the public feed (P4-05.3).
 *
 * The API has no page number and no total count: each response carries the
 * opaque `nextCursor` of the following page. This controller therefore keeps an
 * append-only list of pages and a single cursor, and it never infers another
 * page from the item count.
 *
 * Behaviour that the homepage depends on:
 * - a filter/sort change resets the cursor and drops previously loaded pages, so
 *   stale results cannot be shown while the new request is in flight;
 * - every request carries a generation, and a response from an older generation
 *   is discarded instead of overwriting newer results;
 * - `loadMore` is a no-op while a page is loading or when `nextCursor` is null,
 *   so concurrent clicks cannot append the same page twice;
 * - errors keep already-rendered pages and expose a retry that re-requests the
 *   same cursor; a failed page is never cached as data.
 */
import {
  buildListingSearch,
  type PublicListing,
  type PublicListingQuery,
} from "../api/listings";
import { ApiError } from "../api/client";

export interface ListingFeedPage {
  items: PublicListing[];
  nextCursor: string | null;
}

export type FetchListingPage = (query: PublicListingQuery) => Promise<ListingFeedPage>;

export type ListingFeedStatus = "idle" | "loading" | "ready" | "error";

export interface ListingFeedSnapshot {
  status: ListingFeedStatus;
  /** One entry per fetched page, kept so ad slots stay per page. */
  pages: PublicListing[][];
  items: PublicListing[];
  nextCursor: string | null;
  error: string | null;
  loadingMore: boolean;
  query: PublicListingQuery | null;
}

export const EMPTY_FEED_SNAPSHOT: ListingFeedSnapshot = Object.freeze({
  status: "idle",
  pages: [],
  items: [],
  nextCursor: null,
  error: null,
  loadingMore: false,
  query: null,
});

export interface ListingFeedOptions {
  fetchPage: FetchListingPage;
  onUpdate?: (snapshot: ListingFeedSnapshot) => void;
}

/** Persian, user-facing error text; backend messages are never surfaced raw. */
export function feedErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      return "پارامترهای فید نامعتبر است؛ فیلترها را تغییر دهید.";
    }
    if (error.status === 404) {
      return "فید آگهی‌ها در سرور در دسترس نیست.";
    }
    if (error.status >= 500) {
      return "سرور در حال حاضر پاسخ نمی‌دهد؛ کمی بعد دوباره تلاش کنید.";
    }
    return "دریافت آگهی‌ها با خطا مواجه شد؛ دوباره تلاش کنید.";
  }
  return "اتصال به سرور برقرار نشد؛ اتصال شبکه را بررسی کنید.";
}

/** Serialized identity of a request (excluding the cursor the feed manages). */
function requestKey(query: PublicListingQuery | null): string {
  return query ? buildListingSearch({ ...query, cursor: undefined }) : "";
}

export class PublicListingFeed {
  private snapshot: ListingFeedSnapshot = EMPTY_FEED_SNAPSHOT;
  private query: PublicListingQuery | null = null;
  private key = "";
  private generation = 0;
  private readonly listeners = new Set<(snapshot: ListingFeedSnapshot) => void>();

  constructor(private readonly options: ListingFeedOptions) {}

  getSnapshot(): ListingFeedSnapshot {
    return this.snapshot;
  }

  subscribe(listener: (snapshot: ListingFeedSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Starts a new result set. Repeating the same effective query is ignored, so
   * React re-renders and re-render-safe effects do not refetch.
   */
  setQuery(query: PublicListingQuery | null): void {
    const next = query ? { ...query, cursor: undefined } : null;
    const nextKey = requestKey(next);
    if (nextKey === this.key) return;

    this.key = nextKey;
    this.query = next;
    this.generation += 1;

    if (!next) {
      this.patch({ ...EMPTY_FEED_SNAPSHOT });
      return;
    }

    this.patch({
      status: "loading",
      pages: [],
      items: [],
      nextCursor: null,
      error: null,
      loadingMore: false,
      query: next,
    });
    void this.request(null, this.generation);
  }

  /** Requests the next page; no-op without a cursor or while one is pending. */
  loadMore(): void {
    if (this.snapshot.status !== "ready") return;
    if (this.snapshot.loadingMore) return;
    const cursor = this.snapshot.nextCursor;
    if (!cursor) return;

    this.patch({ loadingMore: true, error: null });
    void this.request(cursor, this.generation);
  }

  /** Retries the failed request: the first page when empty, else the next page. */
  retry(): void {
    if (!this.query) return;

    if (this.snapshot.pages.length === 0) {
      this.generation += 1;
      this.patch({
        status: "loading",
        pages: [],
        items: [],
        nextCursor: null,
        error: null,
        loadingMore: false,
      });
      void this.request(null, this.generation);
      return;
    }

    if (this.snapshot.nextCursor) {
      this.patch({ loadingMore: false, error: null });
      this.loadMore();
    }
  }

  private async request(cursor: string | null, generation: number): Promise<void> {
    const base = this.query;
    if (!base) return;

    const request = cursor ? { ...base, cursor } : base;
    const isNextPage = cursor !== null;

    try {
      const page = await this.options.fetchPage(request);
      // A newer filter/sort already replaced this request: never apply it.
      if (generation !== this.generation) return;

      const pages = isNextPage ? [...this.snapshot.pages, page.items] : [page.items];
      this.patch({
        status: "ready",
        pages,
        items: pages.flat(),
        nextCursor: page.nextCursor,
        error: null,
        loadingMore: false,
        query: base,
      });
    } catch (error) {
      if (generation !== this.generation) return;

      const message = feedErrorMessage(error);
      const hasItems = this.snapshot.items.length > 0;
      this.patch({
        status: hasItems ? "ready" : "error",
        error: message,
        loadingMore: false,
      });
    }
  }

  private patch(partial: Partial<ListingFeedSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...partial };
    for (const listener of this.listeners) listener(this.snapshot);
    this.options.onUpdate?.(this.snapshot);
  }
}
