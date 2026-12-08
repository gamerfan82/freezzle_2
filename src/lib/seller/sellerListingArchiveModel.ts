/**
 * P4-06.8.6 — archiving one of the seller's own server listings.
 *
 * The contract is `POST /seller/listings/:id/archive`
 * (`ListingPublicationService.archiveBySeller`): it moves the listing to
 * `ARCHIVED`, stamps `archivedAt` and `archiveReason = SELLER`, and clears any
 * rejection provenance. The source statuses it accepts are exactly
 * `DRAFT | PENDING_REVIEW | PUBLISHED | REJECTED | SOLD`; `SUSPENDED` and
 * `ARCHIVED` answer 409 `INVALID_TRANSITION`, and a foreign or unknown id is
 * the same neutral 404 as every other seller endpoint.
 *
 * The action is terminal. An archived listing is immutable (content and
 * commercial edits answer 409), it leaves the public feed, and nothing in this
 * module relists it. Eligibility is decided from the fetched status only — not
 * from a dealer flag and not from the local `pending|active|expired|draft`
 * vocabulary — and an unrecognised status fails closed.
 *
 * An accepted request is never treated as success on its own: the detail is
 * re-read and its `ARCHIVED` status is the only confirmation. A reconcile pass
 * issues GETs only; repeating the POST is always a deliberate user action.
 */
import { ApiError } from "../api/client";
import {
  classifySellerApiError,
  fetchSellerListing,
  type SellerListing,
} from "../api/sellerListings";
import { isSellerListingDetailPayload } from "./sellerListingDetailModel";
import { sellerListingStatusLabel } from "./sellerListingListModel";

// ---------------------------------------------------------------------------
// Eligibility
// ---------------------------------------------------------------------------

/** The exact list `archiveBySeller` accepts. `SOLD` is archivable there. */
export const SELLER_ARCHIVE_ELIGIBLE_STATUSES: readonly string[] = [
  "DRAFT",
  "PENDING_REVIEW",
  "PUBLISHED",
  "REJECTED",
  "SOLD",
];

/** States that are never archivable by the seller. */
export const SELLER_ARCHIVE_READ_ONLY_STATUSES: readonly string[] = ["SUSPENDED", "ARCHIVED"];

export type SellerArchiveEligibilityReason =
  | "available"
  | "suspended"
  | "already-archived"
  | "unknown-status";

export interface SellerArchiveEligibility {
  available: boolean;
  status: string | null;
  statusLabel: string;
  reason: SellerArchiveEligibilityReason;
  /** Why the action is absent; `null` while it is available. */
  notice: string | null;
}

/**
 * Decides whether the archive action may be offered.
 *
 * This is the backend's matrix, not a guess: an unknown status is never
 * treated as archivable, and a status the endpoint would reject is never shown
 * as an enabled action.
 */
export function describeSellerArchiveEligibility(dto: {
  status?: unknown;
}): SellerArchiveEligibility {
  const status = typeof dto.status === "string" ? dto.status : null;
  const statusLabel = sellerListingStatusLabel(status);

  if (status !== null && SELLER_ARCHIVE_ELIGIBLE_STATUSES.includes(status)) {
    return { available: true, status, statusLabel, reason: "available", notice: null };
  }

  if (status === "ARCHIVED") {
    return {
      available: false,
      status,
      statusLabel,
      reason: "already-archived",
      notice: "این آگهی بایگانی شده است؛ بایگانی وضعیت پایانی است و اقدام دیگری برای آن وجود ندارد.",
    };
  }

  if (status === "SUSPENDED") {
    return {
      available: false,
      status,
      statusLabel,
      reason: "suspended",
      notice: "این آگهی توسط مدیر معلق شده است؛ بایگانی آن توسط فروشنده ممکن نیست.",
    };
  }

  return {
    available: false,
    status,
    statusLabel,
    reason: "unknown-status",
    notice:
      "وضعیت این آگهی قابل تشخیص نیست؛ برای جلوگیری از تغییر نادرست، بایگانی غیرفعال است.",
  };
}

// ---------------------------------------------------------------------------
// Copy
// ---------------------------------------------------------------------------

export const SELLER_ARCHIVE_ACTION_LABEL = "بایگانی آگهی";
export const SELLER_ARCHIVE_CONFIRM_LABEL = "بله، آگهی بایگانی شود";
export const SELLER_ARCHIVE_CANCEL_LABEL = "انصراف";
export const SELLER_ARCHIVE_CONFIRM_TITLE = "تأیید بایگانی آگهی";

/**
 * What the seller agrees to before anything is sent. It says plainly that the
 * action is server-side, terminal, and not the same as deleting a local draft.
 */
export const SELLER_ARCHIVE_CONFIRM_MESSAGE =
  "بایگانی یک اقدام سمت سرور و پایانی است: این آگهی از فهرست عمومی خارج می‌شود و وضعیت آن «بایگانی‌شده» باقی می‌ماند. این کار با حذف یک پیش‌نویس محلی تفاوت دارد و هیچ آگهی یا پیش‌نویس محلی را حذف نمی‌کند. پس از بایگانی، ویرایش محتوا، قیمت و کارکرد این آگهی ممکن نیست.";

export const SELLER_ARCHIVE_SUCCESS_MESSAGE =
  "آگهی بایگانی شد. سرور وضعیت «بایگانی‌شده» را تأیید کرد و این آگهی از فهرست عمومی خارج شده است.";

/** Shown when the POST was sent but the confirming read did not succeed. */
export const SELLER_ARCHIVE_VERIFY_MESSAGE =
  "درخواست بایگانی ارسال شد اما تأیید وضعیت از سرور ممکن نشد. تا بررسی دوباره، بایگانی را قطعی ندانید؛ درخواست به‌صورت خودکار تکرار نمی‌شود.";

/** Shown when an ambiguous outcome left the listing archivable. */
export function sellerArchiveUnconfirmedMessage(statusLabel: string): string {
  return `نتیجه بایگانی تأیید نشد و وضعیت فعلی سرور هنوز «${statusLabel}» است. اگر می‌خواهید دوباره تلاش کنید، فقط با دکمه زیر یک درخواست دیگر ارسال می‌شود.`;
}

/** Shown when the server is in a state that cannot be archived. */
export function sellerArchiveConflictMessage(statusLabel: string | null): string {
  const status = statusLabel ? ` (وضعیت سرور: «${statusLabel}») ` : " ";
  return `این آگهی در وضعیت فعلی قابل بایگانی نیست${status}و بایگانی انجام نشد. برای دیدن مقدار تازه، صفحه آگهی را دوباره بارگذاری کنید.`;
}

/**
 * Shown when the reconciliation read proved a newer, non-archivable status and
 * the page therefore replaced the stale one it was displaying.
 *
 * It is a different message from `sellerArchiveConflictMessage` on purpose: it
 * must not ask for a reload, because the fresh status (and the edit actions
 * that status allows) is already on screen.
 */
export function sellerArchiveBlockedMessage(statusLabel: string | null): string {
  const status = statusLabel ? ` (وضعیت سرور: «${statusLabel}»)` : "";
  return `این آگهی در وضعیت فعلی قابل بایگانی نیست${status}؛ بایگانی انجام نشد. صفحه با وضعیت تازه سرور به‌روز شد و فقط اقدام‌های مجاز همین وضعیت نمایش داده می‌شود.`;
}

// ---------------------------------------------------------------------------
// Failures
// ---------------------------------------------------------------------------

export type SellerArchiveFailureKind =
  | "unauthenticated"
  | "forbidden"
  | "not-found"
  | "conflict"
  | "rejected"
  | "ambiguous";

export interface SellerArchiveFailure {
  kind: SellerArchiveFailureKind;
  message: string;
  /** Re-read the detail before saying anything about the outcome. */
  reconcile: boolean;
  /** The page's own reload path is the right next step. */
  reload: boolean;
}

/**
 * Classifies a failed archive request without turning it into success.
 *
 * A 409 is a definite refusal (the status cannot be archived), so its
 * reconcile pass only exists to display the server's current status. A network
 * failure or a 5xx is ambiguous: the write may or may not have landed, so the
 * caller re-reads the listing and never repeats the POST on its own.
 */
export function describeSellerArchiveFailure(error: unknown): SellerArchiveFailure {
  if (error instanceof ApiError && error.status === 409) {
    return {
      kind: "conflict",
      message:
        "این آگهی در وضعیت فعلی قابل بایگانی نیست. وضعیت تازه از سرور خوانده می‌شود و درخواست دوباره ارسال نمی‌شود.",
      reconcile: true,
      reload: false,
    };
  }

  const kind = classifySellerApiError(error);

  switch (kind) {
    case "unauthenticated":
      return {
        kind: "unauthenticated",
        message: "نشست شما معتبر نیست. برای بایگانی آگهی دوباره وارد حساب خود شوید.",
        reconcile: false,
        reload: false,
      };
    case "forbidden":
      return {
        kind: "forbidden",
        message: "این حساب اجازه بایگانی این آگهی را ندارد.",
        reconcile: false,
        reload: false,
      };
    case "not-found":
      return {
        kind: "not-found",
        message: "این آگهی دیگر در دسترس نیست. صفحه آگهی‌های سرور را دوباره بارگذاری کنید.",
        reconcile: false,
        reload: true,
      };
    case "server":
    case "network":
    case "unknown":
      return {
        kind: "ambiguous",
        message:
          "پاسخ سرور دریافت نشد و نتیجه بایگانی مشخص نیست. وضعیت آگهی از سرور بررسی می‌شود؛ درخواست دوباره به‌صورت خودکار ارسال نمی‌شود.",
        reconcile: true,
        reload: false,
      };
    default:
      return {
        kind: "rejected",
        message: "درخواست بایگانی پذیرفته نشد و آگهی بایگانی نشد.",
        reconcile: false,
        reload: false,
      };
  }
}

// ---------------------------------------------------------------------------
// Verification (GET only)
// ---------------------------------------------------------------------------

export type SellerArchiveVerification =
  | { state: "archived"; dto: SellerListing }
  | { state: "eligible"; dto: SellerListing; statusLabel: string }
  | { state: "ineligible"; dto: SellerListing; statusLabel: string }
  | { state: "unavailable" };

/**
 * Re-reads the listing to find out whether it is archived.
 *
 * - `archived` is the only confirmed success;
 * - `eligible` means the write did not land and the seller may deliberately
 *   retry;
 * - `ineligible` means the server is in a different, non-archivable state;
 * - `unavailable` covers a failed read or a payload for another listing.
 *
 * This function never sends the archive request.
 */
export async function verifySellerArchive(input: {
  listingId: string;
  fetchDetail?: (listingId: string) => Promise<SellerListing>;
}): Promise<SellerArchiveVerification> {
  const fetchDetail = input.fetchDetail ?? fetchSellerListing;

  let dto: SellerListing;
  try {
    dto = await fetchDetail(input.listingId);
  } catch {
    return { state: "unavailable" };
  }

  if (!isSellerListingDetailPayload(dto, input.listingId)) return { state: "unavailable" };

  if (dto.status === "ARCHIVED") return { state: "archived", dto };

  const eligibility = describeSellerArchiveEligibility(dto);
  if (eligibility.available) return { state: "eligible", dto, statusLabel: eligibility.statusLabel };
  return { state: "ineligible", dto, statusLabel: eligibility.statusLabel };
}
