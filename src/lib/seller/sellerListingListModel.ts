/**
 * P4-06.8.2 — read-only view model for the seller's server-backed listings.
 *
 * The list is a completely separate source from the local `panelStore`:
 *
 * - rows carry an explicit `origin: "server"` and the backend UUID, never a
 *   `my-…` local id and never an inferred source;
 * - the backend status is preserved verbatim (`DRAFT`, `PUBLISHED`, …) and is
 *   never translated into the panel's local `active|pending|expired|draft`
 *   vocabulary; only the Persian label is derived from it;
 * - money stays the exact atomic-unit string the server sent. Grouping is a
 *   pure string operation (`formatAtomicAmount`), never `Number`, so amounts
 *   above `Number.MAX_SAFE_INTEGER` survive untouched;
 * - eligibility reuses the P4-06.7 `resolveSellerFlow` rule; this module
 *   invents no second role check.
 *
 * Cursor pagination lives in `SellerListingsLoader`, a framework-free external
 * store. It guarantees: one first-page request at a time, one load-more at a
 * time, a filter change resets items + cursor and drops any response that
 * belongs to the previous filter, a failed load-more keeps the rows already
 * shown, and a repeated cursor is treated as an invalid response instead of an
 * unbounded loop.
 *
 * Nothing here reads or writes `localStorage`, the panel store or the dealer
 * session.
 */
import {
  SELLER_LISTINGS_MAX_LIMIT,
  classifySellerApiError,
  fetchSellerListings,
  type SellerApiFailureKind,
  type SellerListing,
  type SellerListingCurrency,
  type SellerListingPage,
  type SellerListingStatus,
  type SellerListingsQuery,
} from "../api/sellerListings";
import { CURRENCY_LABELS, formatAtomicAmount, isCurrencyCode } from "../money";
import { resolveSellerFlow, type SellerFlowLocalReason } from "./draftWorkflow";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Page size used for the list; the server accepts 1..50 (default 20). */
export const SELLER_LISTINGS_PAGE_SIZE = 20;

/** All seven backend statuses, in panel display order. */
export const SELLER_LISTING_STATUSES: readonly SellerListingStatus[] = [
  "DRAFT",
  "PENDING_REVIEW",
  "PUBLISHED",
  "REJECTED",
  "SUSPENDED",
  "SOLD",
  "ARCHIVED",
];

/** Persian label per backend status. Deliberately not the local vocabulary. */
export const SELLER_LISTING_STATUS_LABELS: Record<SellerListingStatus, string> = {
  DRAFT: "پیش‌نویس",
  PENDING_REVIEW: "در انتظار بررسی",
  PUBLISHED: "منتشرشده",
  REJECTED: "ردشده",
  SUSPENDED: "معلق",
  SOLD: "فروخته‌شده",
  ARCHIVED: "بایگانی‌شده",
};

/** Shown instead of inventing a status the server never sent. */
export const SELLER_LISTING_UNKNOWN_STATUS_LABEL = "وضعیت نامشخص";

export function isSellerListingStatus(value: unknown): value is SellerListingStatus {
  return (
    typeof value === "string" &&
    (SELLER_LISTING_STATUSES as readonly string[]).includes(value)
  );
}

export function sellerListingStatusLabel(value: unknown): string {
  return isSellerListingStatus(value)
    ? SELLER_LISTING_STATUS_LABELS[value]
    : SELLER_LISTING_UNKNOWN_STATUS_LABEL;
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

const DATE_FORMAT = new Intl.DateTimeFormat("fa-IR", {
  timeZone: "Asia/Tehran",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Gregorian ISO timestamp → Jalali date, or `null` for a missing/invalid value. */
export function formatSellerListingDate(iso: unknown): string | null {
  if (typeof iso !== "string" || iso === "") return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return DATE_FORMAT.format(date);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Row view model
// ---------------------------------------------------------------------------

/** Price exactly as the server sent it, plus a display-only grouping. */
export interface SellerListingPriceView {
  /** Canonical atomic-unit string; never a number, never rounded. */
  amount: string | null;
  currency: SellerListingCurrency | null;
  /** Persian currency name from the local money vocabulary. */
  currencyLabel: string | null;
  /** Exact grouped amount, `null` when a piece is missing or malformed. */
  formattedAmount: string | null;
  negotiable: boolean;
}

export function toSellerListingPriceView(price: unknown): SellerListingPriceView {
  const source =
    price && typeof price === "object" ? (price as Partial<SellerListing["price"]>) : {};
  const amount = typeof source.amount === "string" ? source.amount : null;
  const currency = isCurrencyCode(source.currency) ? source.currency : null;

  return {
    amount,
    currency,
    currencyLabel: currency ? CURRENCY_LABELS[currency] : null,
    formattedAmount: amount !== null && currency ? formatAtomicAmount(amount, currency) : null,
    negotiable: source.negotiable === true,
  };
}

export interface SellerListingRow {
  /** Explicit origin: this row never comes from the local listing store. */
  origin: "server";
  /** Backend UUID — the only identity used for keys and de-duplication. */
  id: string;
  /** Public slug, kept read-only; this phase never links to it. */
  slug: string;
  /** Exact backend status, or `null` when the payload had none. */
  status: string | null;
  statusLabel: string;
  title: string;
  price: SellerListingPriceView;
  createdAt: string;
  updatedAt: string;
  createdAtLabel: string | null;
  updatedAtLabel: string | null;
  rejection: SellerListingRejectionView | null;
}

export interface SellerListingRejectionView {
  reason: string;
  rejectedAt: string;
  rejectedAtLabel: string | null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** Maps one backend record; missing optional fields become `null`, never guesses. */
export function toSellerListingRow(listing: SellerListing): SellerListingRow {
  const status = typeof listing.status === "string" ? listing.status : null;
  const rejection = listing.rejection;

  return {
    origin: "server",
    id: listing.id,
    slug: typeof listing.slug === "string" ? listing.slug : "",
    status,
    statusLabel: sellerListingStatusLabel(status),
    title: typeof listing.title === "string" ? listing.title : "",
    price: toSellerListingPriceView(listing.price),
    createdAt: typeof listing.createdAt === "string" ? listing.createdAt : "",
    updatedAt: typeof listing.updatedAt === "string" ? listing.updatedAt : "",
    createdAtLabel: formatSellerListingDate(listing.createdAt),
    updatedAtLabel: formatSellerListingDate(listing.updatedAt),
    rejection:
      rejection && typeof rejection.reason === "string"
        ? {
            reason: rejection.reason,
            rejectedAt: stringOrNull(rejection.rejectedAt) ?? "",
            rejectedAtLabel: formatSellerListingDate(rejection.rejectedAt),
          }
        : null,
  };
}

/** Appends rows the list does not have yet, keyed by backend UUID. */
export function mergeSellerListingRows(
  existing: readonly SellerListingRow[],
  incoming: readonly SellerListingRow[],
): SellerListingRow[] {
  const seen = new Set(existing.map((row) => row.id));
  const merged = [...existing];
  for (const row of incoming) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    merged.push(row);
  }
  return merged;
}

// ---------------------------------------------------------------------------
// Payload validation (fail safe, never "empty")
// ---------------------------------------------------------------------------

function isSellerListingRecord(value: unknown): value is SellerListing {
  if (!value || typeof value !== "object") return false;
  const listing = value as Partial<SellerListing>;
  if (typeof listing.id !== "string" || listing.id === "") return false;
  if (typeof listing.title !== "string") return false;
  if (typeof listing.createdAt !== "string") return false;
  // An unknown status string is displayed as unknown; a non-string is invalid.
  if (listing.status !== undefined && typeof listing.status !== "string") return false;
  if (
    listing.price !== undefined &&
    (listing.price === null || typeof listing.price !== "object")
  ) {
    return false;
  }
  return true;
}

/**
 * A page is trusted only when `items` is an array and `nextCursor` is a string
 * or `null`. Anything else is reported as an invalid response so the UI never
 * renders a broken payload as "no listings".
 */
export function isSellerListingPage(value: unknown): value is SellerListingPage {
  if (!value || typeof value !== "object") return false;
  const page = value as Partial<SellerListingPage>;
  if (!Array.isArray(page.items)) return false;
  if (page.nextCursor !== null && typeof page.nextCursor !== "string") return false;
  return page.items.every(isSellerListingRecord);
}

// ---------------------------------------------------------------------------
// Eligibility
// ---------------------------------------------------------------------------

export interface SellerListingsSession {
  sessionStatus: "initializing" | "authenticated" | "unauthenticated";
  /** Backend role, when the session knows it. */
  role: string | null;
  /** A legacy dealer session exists in localStorage. */
  hasDealerSession: boolean;
}

export type SellerListingsEligibility =
  | { eligible: true; reason: null }
  | { eligible: false; reason: SellerFlowLocalReason };

/**
 * Server listings belong to an authenticated regular `USER` only.
 *
 * The decision is the P4-06.7 `resolveSellerFlow` rule, so a guest, an
 * unauthenticated/initializing session, a non-`USER` role and a dealer session
 * all stay excluded by the same code path the wizard already uses.
 */
export function resolveSellerListingsEligibility(
  session: SellerListingsSession,
): SellerListingsEligibility {
  const flow = resolveSellerFlow({
    sessionStatus: session.sessionStatus,
    role: session.role,
    // The list is not an edit flow; `false` cannot make an otherwise rejected
    // session eligible.
    isEditMode: false,
    hasDealerSession: session.hasDealerSession,
  });

  return flow.mode === "SERVER"
    ? { eligible: true, reason: null }
    : { eligible: false, reason: flow.reason ?? "not-a-user" };
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type SellerListingsErrorKind = SellerApiFailureKind | "invalid-response";

export interface SellerListingsError {
  kind: SellerListingsErrorKind;
  /** Persian message for the UI; the backend's own message is never shown. */
  message: string;
  retryable: boolean;
}

/** Only these failures can plausibly succeed on an identical retry. */
const RETRYABLE_KINDS: ReadonlySet<SellerListingsErrorKind> = new Set([
  "network",
  "server",
  "unknown",
  "invalid-response",
]);

/**
 * Turns any failure into a category the panel can render.
 *
 * A 401 is a session problem (never an empty list), a 403 is an access problem
 * and both are non-retryable; network and 5xx are retryable. The shared
 * `classifySellerApiError` remains the single source of the category, so a
 * domain code such as `SLUG_TAKEN` is still classified by code, not status.
 */
export function describeSellerListingsError(error: unknown): SellerListingsError {
  const kind = classifySellerApiError(error);

  switch (kind) {
    case "unauthenticated":
      return {
        kind,
        message: "نشست شما معتبر نیست. لطفاً دوباره وارد حساب خود شوید.",
        retryable: false,
      };
    case "forbidden":
      return {
        kind,
        message: "این حساب اجازه دسترسی به آگهی‌های سرور را ندارد.",
        retryable: false,
      };
    case "network":
      return {
        kind,
        message: "ارتباط با سرور برقرار نشد. اتصال خود را بررسی کنید.",
        retryable: true,
      };
    case "server":
      return {
        kind,
        message: "سرور موقتاً پاسخ نمی‌دهد. کمی بعد دوباره تلاش کنید.",
        retryable: true,
      };
    default:
      return {
        kind,
        message: "دریافت آگهی‌های سرور ممکن نشد.",
        retryable: RETRYABLE_KINDS.has(kind),
      };
  }
}

export function invalidSellerListingsResponse(): SellerListingsError {
  return {
    kind: "invalid-response",
    message: "پاسخ سرور قابل خواندن نبود. دوباره تلاش کنید.",
    retryable: true,
  };
}

// ---------------------------------------------------------------------------
// Pagination loader
// ---------------------------------------------------------------------------

export type SellerListingsPhase = "idle" | "loading-first" | "loading-more";

export interface SellerListingsState {
  /** Active backend status filter; `null` means "all statuses". */
  status: SellerListingStatus | null;
  items: readonly SellerListingRow[];
  nextCursor: string | null;
  phase: SellerListingsPhase;
  /** `true` only after a first page was received successfully. */
  loaded: boolean;
  pagesLoaded: number;
  /** First-page (or refresh) failure; the list is not shown. */
  error: SellerListingsError | null;
  /** Load-more failure; the rows already loaded stay visible. */
  moreError: SellerListingsError | null;
}

export const EMPTY_SELLER_LISTINGS_STATE: SellerListingsState = Object.freeze({
  status: null,
  items: Object.freeze([]) as readonly SellerListingRow[],
  nextCursor: null,
  phase: "idle" as SellerListingsPhase,
  loaded: false,
  pagesLoaded: 0,
  error: null,
  moreError: null,
});

export type SellerListingsFetcher = (query: SellerListingsQuery) => Promise<SellerListingPage>;

export interface SellerListingsLoaderOptions {
  /** Defaults to the shared `fetchSellerListings` client. */
  fetchPage?: SellerListingsFetcher;
  /** Page size; clamped to the documented 1..50 range. */
  limit?: number;
}

/**
 * External store for one filtered, paginated list.
 *
 * A generation counter is bumped on every reset (filter change, refresh), so a
 * response that arrives after the filter moved on is dropped instead of being
 * appended to a list it no longer belongs to. That is what makes it impossible
 * to reuse a cursor across status filters.
 */
export class SellerListingsLoader {
  private readonly fetchPage: SellerListingsFetcher;
  private readonly limit: number;
  private readonly listeners = new Set<() => void>();
  private snapshot: SellerListingsState = EMPTY_SELLER_LISTINGS_STATE;
  private generation = 0;
  private loading: "none" | "first" | "more" = "none";
  private started = false;

  constructor(options: SellerListingsLoaderOptions = {}) {
    this.fetchPage = options.fetchPage ?? ((query) => fetchSellerListings(query));
    const limit = options.limit ?? SELLER_LISTINGS_PAGE_SIZE;
    this.limit = Math.min(
      SELLER_LISTINGS_MAX_LIMIT,
      Math.max(1, Math.trunc(Number.isFinite(limit) ? limit : SELLER_LISTINGS_PAGE_SIZE)),
    );
  }

  getSnapshot = (): SellerListingsState => this.snapshot;

  getServerSnapshot = (): SellerListingsState => EMPTY_SELLER_LISTINGS_STATE;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Loads the first page once; later calls are no-ops. */
  ensureLoaded(): void {
    if (this.started) return;
    this.started = true;
    this.reset(this.snapshot.status);
  }

  /** Changes the status filter: clears rows + cursor and loads page one. */
  setStatus(status: SellerListingStatus | null): void {
    if (this.started && status === this.snapshot.status) return;
    this.started = true;
    this.reset(status);
  }

  /** Manual full refresh: restarts pagination from the first page. */
  refresh(): void {
    // One first-page request at a time; the button is also disabled meanwhile.
    if (this.loading === "first") return;
    this.started = true;
    this.reset(this.snapshot.status);
  }

  /** Appends the next page; ignored while another request is in flight. */
  loadMore(): void {
    if (this.loading !== "none") return;
    if (!this.snapshot.loaded || !this.snapshot.nextCursor) return;

    void this.loadMorePage(this.generation, this.snapshot.status, this.snapshot.nextCursor);
  }

  private reset(status: SellerListingStatus | null): void {
    this.generation += 1;
    this.loading = "none";
    this.commit({
      status,
      items: [],
      nextCursor: null,
      phase: "loading-first",
      loaded: false,
      pagesLoaded: 0,
      error: null,
      moreError: null,
    });
    void this.loadFirstPage(this.generation, status);
  }

  private async loadFirstPage(
    generation: number,
    status: SellerListingStatus | null,
  ): Promise<void> {
    this.loading = "first";

    try {
      const page = await this.fetchPage({
        status: status ?? undefined,
        limit: this.limit,
      });

      // A newer reset superseded this request: drop the answer entirely.
      if (generation !== this.generation) return;
      this.loading = "none";

      if (!isSellerListingPage(page)) {
        this.commit({
          items: [],
          nextCursor: null,
          phase: "idle",
          loaded: false,
          pagesLoaded: 0,
          error: invalidSellerListingsResponse(),
          moreError: null,
        });
        return;
      }

      this.commit({
        items: mergeSellerListingRows([], page.items.map(toSellerListingRow)),
        nextCursor: page.nextCursor,
        phase: "idle",
        loaded: true,
        pagesLoaded: 1,
        error: null,
        moreError: null,
      });
    } catch (error) {
      if (generation !== this.generation) return;
      this.loading = "none";
      this.commit({
        items: [],
        nextCursor: null,
        phase: "idle",
        loaded: false,
        pagesLoaded: 0,
        error: describeSellerListingsError(error),
        moreError: null,
      });
    }
  }

  private async loadMorePage(
    generation: number,
    status: SellerListingStatus | null,
    cursor: string,
  ): Promise<void> {
    this.loading = "more";
    this.commit({ phase: "loading-more", moreError: null });

    try {
      const page = await this.fetchPage({
        status: status ?? undefined,
        limit: this.limit,
        cursor,
      });

      if (generation !== this.generation) return;
      this.loading = "none";

      // A page pointing back at the cursor it was fetched with would loop
      // forever; it is reported instead of followed.
      if (!isSellerListingPage(page) || page.nextCursor === cursor) {
        this.commit({
          phase: "idle",
          moreError: invalidSellerListingsResponse(),
        });
        return;
      }

      this.commit({
        items: mergeSellerListingRows(
          this.snapshot.items,
          page.items.map(toSellerListingRow),
        ),
        nextCursor: page.nextCursor,
        phase: "idle",
        loaded: true,
        pagesLoaded: this.snapshot.pagesLoaded + 1,
        moreError: null,
      });
    } catch (error) {
      if (generation !== this.generation) return;
      this.loading = "none";
      // Rows and cursor stay exactly as they were, so a retry reuses the same
      // cursor under the same filter status.
      this.commit({
        phase: "idle",
        moreError: describeSellerListingsError(error),
      });
    }
  }

  private commit(patch: Partial<SellerListingsState>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) listener();
  }
}
