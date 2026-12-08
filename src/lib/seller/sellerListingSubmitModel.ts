/**
 * P4-07.5 / P4-07.6.1 — explicit submission of a draft or rejected server listing.
 *
 * Both source statuses share one flow; only the copy differs (`sellerSubmitCopy`).
 *
 * The contract is the existing seller API; nothing here invents a route:
 *
 *   GET  /seller/listings/:id   → the seller's own detail (ownership is enforced
 *                                 by the endpoint: a foreign listing is the same
 *                                 neutral 404 as a missing one)
 *   POST /seller/listings/:id/submit
 *        → `ListingPublicationService.submitForReview`, which accepts
 *          `DRAFT | REJECTED`, requires the media policy below, and answers
 *          `409 INVALID_TRANSITION` for any other status or `409 NO_MEDIA` when
 *          the listing has no uploaded photo (`listing-media.policy.ts`).
 *
 * The media policy mirrored here is the unified backend rule: at least one
 * uploaded photo. Photo approval is not a precondition any more — the seller
 * uploads photos, submits once, and a single moderator decision covers the
 * listing and its whole gallery (`ListingPublicationService.approve`).
 *
 * The model is pure: it reads only the given DTO, never localStorage, never the
 * draft wizard's record and never a cached list row. Eligibility is decided from
 * the exact backend status, and anything unknown or inconsistent fails closed —
 * a missing primary is never treated as approved.
 *
 * A successful submission is never inferred from the POST reply: only a fresh
 * detail read whose status is `PENDING_REVIEW` counts (`verifySellerSubmit`).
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
// Backend contract (mirrored, never redefined)
// ---------------------------------------------------------------------------

/** `submitForReview` accepts exactly these source statuses. */
export const SELLER_SUBMIT_SOURCE_STATUSES: readonly string[] = ["DRAFT", "REJECTED"];

/** The status a confirmed submission must have reached. */
export const SELLER_SUBMIT_TARGET_STATUS = "PENDING_REVIEW";

/** 409 codes that mean "the media policy is not satisfied". */
export const SELLER_SUBMIT_MEDIA_CODES: readonly string[] = ["NO_MEDIA"];

// ---------------------------------------------------------------------------
// Media preconditions
// ---------------------------------------------------------------------------

export type SellerSubmitMediaState = "READY" | "NO_MEDIA" | "INVALID_MEDIA";

export interface SellerSubmitMediaEvaluation {
  state: SellerSubmitMediaState;
  ready: boolean;
  /** Rows the seller DTO actually carries (purged rows are already omitted). */
  mediaCount: number;
  /** Photos beyond the primary one; informational only, they never block. */
  pendingSecondaryCount: number;
  /**
   * Moderation state of the single primary row, or `null` when there is none.
   * Informational: the unified workflow never gates submission on it.
   */
  primaryStatus: "APPROVED" | "PENDING" | "REJECTED" | null;
  /** Precise Persian explanation of this state. */
  message: string;
  /** Short label for the readiness list. */
  label: string;
}

const MEDIA_MESSAGES: Record<SellerSubmitMediaState, string> = {
  READY:
    "تصاویر این آگهی بارگذاری شده‌اند؛ با ارسال آگهی، همهٔ آن‌ها همراه آگهی بررسی می‌شوند.",
  NO_MEDIA:
    "این آگهی هیچ تصویری ندارد. حداقل یک تصویر بارگذاری کنید؛ تصاویر همراه آگهی بررسی می‌شوند.",
  INVALID_MEDIA:
    "وضعیت تصاویر این آگهی قابل تشخیص یا ناسازگار است؛ برای جلوگیری از ارسال نادرست، ارسال انجام نمی‌شود. صفحه آگهی را دوباره بارگذاری کنید.",
};

const MEDIA_LABELS: Record<SellerSubmitMediaState, string> = {
  READY: "تصویر بارگذاری‌شده",
  NO_MEDIA: "بدون تصویر",
  INVALID_MEDIA: "وضعیت تصاویر نامشخص",
};

function mediaResult(
  state: SellerSubmitMediaState,
  extra: Partial<Omit<SellerSubmitMediaEvaluation, "state" | "message" | "label">> = {},
): SellerSubmitMediaEvaluation {
  return {
    state,
    ready: state === "READY",
    mediaCount: extra.mediaCount ?? 0,
    pendingSecondaryCount: extra.pendingSecondaryCount ?? 0,
    primaryStatus: extra.primaryStatus ?? null,
    message: MEDIA_MESSAGES[state],
    label: MEDIA_LABELS[state],
  };
}

/**
 * Evaluates the unified media rule from the seller detail DTO: at least one
 * uploaded photo. The moderation state of a photo is reported but never blocks.
 *
 * Inconsistent data still fails closed instead of being interpreted: a malformed
 * row, more than one primary image or an unrecognised state renders as
 * `INVALID_MEDIA`.
 */
export function evaluateSellerSubmitMedia(media: unknown): SellerSubmitMediaEvaluation {
  if (!Array.isArray(media)) return mediaResult("INVALID_MEDIA");

  const rows: Array<{ isPrimary: boolean; status: string }> = [];
  for (const row of media) {
    if (!row || typeof row !== "object") return mediaResult("INVALID_MEDIA");
    const candidate = row as { isPrimary?: unknown; status?: unknown };
    if (typeof candidate.isPrimary !== "boolean" || typeof candidate.status !== "string") {
      return mediaResult("INVALID_MEDIA");
    }
    rows.push({ isPrimary: candidate.isPrimary, status: candidate.status });
  }

  const mediaCount = rows.length;
  const pendingSecondaryCount = rows.filter(
    (row) => !row.isPrimary && row.status === "PENDING",
  ).length;

  if (mediaCount === 0) return mediaResult("NO_MEDIA");

  const primaries = rows.filter((row) => row.isPrimary);
  if (primaries.length === 0) {
    return mediaResult("READY", { mediaCount, pendingSecondaryCount, primaryStatus: null });
  }
  // The backend finds "the" primary; two of them is not a state this UI can
  // describe, so it is refused rather than resolved by picking one.
  if (primaries.length > 1) return mediaResult("INVALID_MEDIA", { mediaCount, pendingSecondaryCount });

  const primaryStatus = primaries[0].status;
  if (
    primaryStatus === "APPROVED" ||
    primaryStatus === "PENDING" ||
    primaryStatus === "REJECTED"
  ) {
    // A photo awaiting or previously denied a separate decision no longer blocks:
    // the single listing decision reviews the whole gallery.
    return mediaResult("READY", { mediaCount, pendingSecondaryCount, primaryStatus });
  }

  return mediaResult("INVALID_MEDIA", { mediaCount, pendingSecondaryCount });
}

// ---------------------------------------------------------------------------
// Status eligibility
// ---------------------------------------------------------------------------

export type SellerSubmitStatusReason =
  | "rejected"
  | "draft"
  | "not-submittable"
  | "unknown-status";

export interface SellerSubmitEligibility {
  /** Exact backend status, or `null` when the payload carried none. */
  status: string | null;
  statusLabel: string;
  reason: SellerSubmitStatusReason;
  statusAllowed: boolean;
  media: SellerSubmitMediaEvaluation;
  /** Both the status and the media policy allow one POST right now. */
  canSubmit: boolean;
  /** What still blocks a submission; `null` while nothing does. */
  blockedMessage: string | null;
  /** Ready-state note (pending secondaries never block). */
  readyNote: string | null;
}

function statusBlockedMessage(status: string | null, statusLabel: string): string {
  switch (status) {
    case "PENDING_REVIEW":
      return "این آگهی همین حالا در انتظار بررسی است؛ ارسال دوباره لازم نیست.";
    case "PUBLISHED":
      return "این آگهی منتشر شده است؛ ارسال دوباره لازم نیست. تغییر محتوا آن را برای بررسی دوباره به «در انتظار بررسی» منتقل می‌کند.";
    case "SUSPENDED":
      return "این آگهی توسط مدیر معلق شده است؛ ارسال دوباره ممکن نیست.";
    case "SOLD":
      return "این آگهی فروخته شده است؛ ارسال دوباره ممکن نیست.";
    case "ARCHIVED":
      return "این آگهی بایگانی شده است و وضعیت آن پایانی است؛ ارسال دوباره ممکن نیست.";
    default:
      return status
        ? `وضعیت «${statusLabel}» اجازه ارسال دوباره نمی‌دهد؛ هیچ درخواستی ارسال نمی‌شود.`
        : "وضعیت این آگهی قابل تشخیص نیست؛ برای جلوگیری از ارسال نادرست، ارسال دوباره غیرفعال است.";
  }
}

/** Decides whether a submission attempt may be made, from the fetched DTO only. */
export function describeSellerSubmitEligibility(dto: {
  status?: unknown;
  media?: unknown;
}): SellerSubmitEligibility {
  const status = typeof dto.status === "string" ? dto.status : null;
  const statusLabel = sellerListingStatusLabel(status);
  const media = evaluateSellerSubmitMedia(dto.media);

  if (status === "REJECTED" || status === "DRAFT") {
    return {
      status,
      statusLabel,
      reason: status === "REJECTED" ? "rejected" : "draft",
      statusAllowed: true,
      media,
      canSubmit: media.ready,
      blockedMessage: media.ready ? null : media.message,
      readyNote:
        media.pendingSecondaryCount > 0
          ? "همهٔ تصاویر با یک تصمیم مدیر بررسی می‌شوند؛ تصاویر غیراصلی وضعیت ارسال را تغییر نمی‌دهند."
          : null,
    };
  }

  return {
    status,
    statusLabel,
    reason: status === null ? "unknown-status" : "not-submittable",
    statusAllowed: false,
    media,
    canSubmit: false,
    blockedMessage: statusBlockedMessage(status, statusLabel),
    readyNote: null,
  };
}

// ---------------------------------------------------------------------------
// Copy
// ---------------------------------------------------------------------------

export const SELLER_SUBMIT_SECTION_TITLE = "ارسال دوباره برای بررسی";

export const SELLER_SUBMIT_HINT =
  "ارسال دوباره فقط با همین اقدام صریح انجام می‌شود: نه ویرایش محتوا و نه بارگذاری تصویر، آگهی را به‌صورت خودکار ارسال نمی‌کند. پیش از ارسال، وضعیت تازه از سرور خوانده می‌شود و اگر شرط‌ها برقرار نباشند هیچ درخواستی فرستاده نمی‌شود.";

export const SELLER_SUBMIT_RULES = [
  "ویرایش محتوا وضعیت بررسی را تغییر نمی‌دهد؛ آگهی ردشده تا ارسال دوباره ردشده می‌ماند.",
  "تصاویر جداگانه تأیید یا رد نمی‌شوند؛ مدیر آگهی و همهٔ تصاویر آن را با هم بررسی می‌کند.",
  "برای ارسال، فقط داشتن حداقل یک تصویر لازم است.",
];

export const SELLER_SUBMIT_ACTION_LABEL = "ارسال دوباره برای بررسی";
export const SELLER_SUBMIT_CONFIRM_TITLE = "تأیید ارسال دوباره برای بررسی";
export const SELLER_SUBMIT_CONFIRM_MESSAGE =
  "با این کار آگهی به وضعیت «در انتظار بررسی» منتقل می‌شود و دلیل رد شدن فعلی پاک می‌شود. تا تأیید مدیر، آگهی در صفحه عمومی نمایش داده نمی‌شود. این اقدام سمت سرور است و فقط با تأیید همین پنجره انجام می‌شود.";
export const SELLER_SUBMIT_CONFIRM_LABEL = "بله، ارسال دوباره شود";
export const SELLER_SUBMIT_CANCEL_LABEL = "انصراف";
export const SELLER_SUBMIT_RUNNING_LABEL = "در حال بررسی وضعیت و ارسال…";
export const SELLER_SUBMIT_CHECK_LABEL = "بررسی دوباره وضعیت";
export const SELLER_SUBMIT_CHECKING_LABEL = "در حال بررسی…";
export const SELLER_SUBMIT_RETRY_LABEL = "ارسال دوباره (با خواندن تازه وضعیت)";
export const SELLER_SUBMIT_RELOAD_LABEL = "بارگذاری دوباره آگهی";
export const SELLER_SUBMIT_SIGN_IN_LABEL = "ورود به حساب";

export const SELLER_SUBMIT_SUCCESS_MESSAGE =
  "آگهی با تأیید سرور برای بررسی دوباره ارسال شد. وضعیت جدید «در انتظار بررسی» است و دلیل رد شدن پاک شد. تا تأیید مدیر، آگهی در صفحه عمومی نمایش داده نمی‌شود.";

/** The default (rejected) wording; a draft reads through `sellerSubmitVerifyMessage`. */
export const SELLER_SUBMIT_VERIFY_MESSAGE = sellerSubmitVerifyMessage();

export const SELLER_SUBMIT_FRESH_READ_FAILED_MESSAGE =
  "وضعیت تازه آگهی از سرور خوانده نشد؛ برای جلوگیری از ارسال نادرست، هیچ درخواستی ارسال نشد.";

export const SELLER_SUBMIT_STATUS_CONFLICT_MESSAGE =
  "وضعیت این آگهی در سرور تغییر کرده است. وضعیت تازه از سرور خوانده می‌شود و درخواست دوباره به‌صورت خودکار ارسال نمی‌شود.";

export const SELLER_SUBMIT_AUTH_MESSAGE =
  "نشست شما معتبر نیست. برای ارسال دوباره آگهی دوباره وارد حساب خود شوید.";

export const SELLER_SUBMIT_FORBIDDEN_MESSAGE =
  "این حساب اجازه ارسال دوباره این آگهی را ندارد.";

export const SELLER_SUBMIT_NOT_FOUND_MESSAGE =
  "این آگهی در دسترس نیست. صفحه آگهی‌های سرور را دوباره بارگذاری کنید.";

export const SELLER_SUBMIT_INVALID_REQUEST_MESSAGE =
  "درخواست ارسال دوباره پذیرفته نشد. وضعیت آگهی را دوباره بررسی کنید.";

// ---------------------------------------------------------------------------
// Status-specific copy (one flow, two readings)
// ---------------------------------------------------------------------------

/**
 * The same submission flow, worded for the status it was opened for.
 *
 * A `DRAFT` has never been reviewed, so "دوباره" and the rejection notice are
 * wrong for it; a `REJECTED` listing is sent again after a correction. Nothing
 * else differs: the confirmation, the fresh read, the single POST and the
 * verifying read are identical for both.
 */
export type SellerSubmitKind = "draft" | "rejected";

export interface SellerSubmitCopy {
  kind: SellerSubmitKind;
  /** The action's name inside shared outcome messages ("ارسال" vs "ارسال دوباره"). */
  actionNoun: string;
  sectionTitle: string;
  hint: string;
  rules: readonly string[];
  actionLabel: string;
  confirmTitle: string;
  confirmMessage: string;
  confirmLabel: string;
  runningLabel: string;
  retryLabel: string;
  successMessage: string;
}

export const SELLER_SUBMIT_DRAFT_SECTION_TITLE = "ارسال پیش‌نویس برای بررسی";

export const SELLER_SUBMIT_DRAFT_HINT =
  "ارسال برای بررسی فقط با همین اقدام صریح انجام می‌شود: نه ویرایش محتوا و نه بارگذاری تصویر، پیش‌نویس را به‌صورت خودکار ارسال نمی‌کند. پیش از ارسال، وضعیت تازه از سرور خوانده می‌شود و اگر شرط‌ها برقرار نباشند هیچ درخواستی فرستاده نمی‌شود.";

export const SELLER_SUBMIT_DRAFT_RULES = [
  "پیش‌نویس تا ارسال صریح در وضعیت «پیش‌نویس» می‌ماند و در صفحه عمومی نمایش داده نمی‌شود.",
  "پس از ارسال، آگهی تا تأیید مدیر در صفحه عمومی نمایش داده نمی‌شود.",
  "برای ارسال، فقط داشتن حداقل یک تصویر لازم است؛ تصاویر جداگانه بررسی نمی‌شوند.",
];

export const SELLER_SUBMIT_DRAFT_ACTION_LABEL = "ارسال برای بررسی";
export const SELLER_SUBMIT_DRAFT_CONFIRM_TITLE = "تأیید ارسال پیش‌نویس برای بررسی";
export const SELLER_SUBMIT_DRAFT_CONFIRM_MESSAGE =
  "با این کار پیش‌نویس به وضعیت «در انتظار بررسی» منتقل می‌شود. تا تأیید مدیر، آگهی در صفحه عمومی نمایش داده نمی‌شود. این اقدام سمت سرور است و فقط با تأیید همین پنجره انجام می‌شود.";
export const SELLER_SUBMIT_DRAFT_CONFIRM_LABEL = "بله، ارسال شود";
export const SELLER_SUBMIT_DRAFT_RETRY_LABEL = "ارسال برای بررسی (با خواندن تازه وضعیت)";

export const SELLER_SUBMIT_DRAFT_SUCCESS_MESSAGE =
  "پیش‌نویس با تأیید سرور برای بررسی ارسال شد. وضعیت جدید «در انتظار بررسی» است و تا تأیید مدیر، آگهی در صفحه عمومی نمایش داده نمی‌شود.";

/** Resolves the copy for a status; an unknown status reads as the rejected set. */
export function sellerSubmitCopy(status: string | null): SellerSubmitCopy {
  if (status === "DRAFT") {
    return {
      kind: "draft",
      actionNoun: "ارسال",
      sectionTitle: SELLER_SUBMIT_DRAFT_SECTION_TITLE,
      hint: SELLER_SUBMIT_DRAFT_HINT,
      rules: SELLER_SUBMIT_DRAFT_RULES,
      actionLabel: SELLER_SUBMIT_DRAFT_ACTION_LABEL,
      confirmTitle: SELLER_SUBMIT_DRAFT_CONFIRM_TITLE,
      confirmMessage: SELLER_SUBMIT_DRAFT_CONFIRM_MESSAGE,
      confirmLabel: SELLER_SUBMIT_DRAFT_CONFIRM_LABEL,
      runningLabel: SELLER_SUBMIT_RUNNING_LABEL,
      retryLabel: SELLER_SUBMIT_DRAFT_RETRY_LABEL,
      successMessage: SELLER_SUBMIT_DRAFT_SUCCESS_MESSAGE,
    };
  }

  return {
    kind: "rejected",
    actionNoun: "ارسال دوباره",
    sectionTitle: SELLER_SUBMIT_SECTION_TITLE,
    hint: SELLER_SUBMIT_HINT,
    rules: SELLER_SUBMIT_RULES,
    actionLabel: SELLER_SUBMIT_ACTION_LABEL,
    confirmTitle: SELLER_SUBMIT_CONFIRM_TITLE,
    confirmMessage: SELLER_SUBMIT_CONFIRM_MESSAGE,
    confirmLabel: SELLER_SUBMIT_CONFIRM_LABEL,
    runningLabel: SELLER_SUBMIT_RUNNING_LABEL,
    retryLabel: SELLER_SUBMIT_RETRY_LABEL,
    successMessage: SELLER_SUBMIT_SUCCESS_MESSAGE,
  };
}

/** The ambiguous-outcome notice, worded for the action that was attempted. */
export function sellerSubmitVerifyMessage(actionNoun = "ارسال دوباره"): string {
  return `درخواست ${actionNoun} فرستاده شد اما تأیید وضعیت از سرور ممکن نشد. تا بررسی دوباره، ${actionNoun} را قطعی ندانید؛ درخواست به‌صورت خودکار تکرار نمی‌شود.`;
}

/** Shown when a media-policy 409 refused the submission. */
export function sellerSubmitMediaRefusalMessage(code: string): string {
  if (code === "NO_MEDIA") {
    return "سرور ارسال را نپذیرفت: این آگهی هیچ تصویری ندارد.";
  }

  return "سرور ارسال را نپذیرفت: شرط تصویری ارسال برقرار نیست.";
}

/** The ambiguous outcome that the fresh read resolves to "still not submitted". */
export function sellerSubmitUnconfirmedMessage(
  statusLabel: string | null,
  actionNoun = "ارسال دوباره",
): string {
  const status = statusLabel ? ` (وضعیت سرور: «${statusLabel}»)` : "";
  return `نتیجه ${actionNoun} تأیید نشد و وضعیت فعلی سرور${status} است. برای تلاش دوباره، وضعیت هنگام ${actionNoun} از نو خوانده می‌شود و فقط با دکمه زیر یک درخواست دیگر فرستاده می‌شود.`;
}

/** The fresh read proved a different, non-submittable status. */
export function sellerSubmitStatusChangedMessage(
  statusLabel: string | null,
  actionNoun = "ارسال دوباره",
): string {
  const status = statusLabel ? `«${statusLabel}»` : "نامشخص";
  return `وضعیت تازه سرور ${status} است و ${actionNoun} انجام نشد. صفحه با وضعیت تازه سرور به‌روز شد و فقط اقدام‌های مجاز همین وضعیت نمایش داده می‌شود.`;
}

// ---------------------------------------------------------------------------
// Fresh detail read and verification (GET only)
// ---------------------------------------------------------------------------

export type SellerSubmitVerification =
  | { state: "submitted"; dto: SellerListing }
  | { state: "unchanged"; dto: SellerListing; eligibility: SellerSubmitEligibility }
  | { state: "other-status"; dto: SellerListing; statusLabel: string }
  | { state: "unavailable" };

/**
 * Re-reads the listing without ever sending a submission.
 *
 * - `submitted` is the only success, and only for `PENDING_REVIEW`;
 * - `unchanged` means the listing is still in a source status, with the media
 *   policy re-evaluated from this same response;
 * - `other-status` means the server moved somewhere else (archived, suspended…);
 * - `unavailable` covers a failed read or a payload for another listing.
 */
export async function verifySellerSubmit(input: {
  listingId: string;
  fetchDetail?: (listingId: string) => Promise<SellerListing>;
}): Promise<SellerSubmitVerification> {
  const fetchDetail = input.fetchDetail ?? fetchSellerListing;

  let dto: SellerListing;
  try {
    dto = await fetchDetail(input.listingId);
  } catch {
    return { state: "unavailable" };
  }

  if (!isSellerListingDetailPayload(dto, input.listingId)) return { state: "unavailable" };

  if (dto.status === SELLER_SUBMIT_TARGET_STATUS) return { state: "submitted", dto };

  if (SELLER_SUBMIT_SOURCE_STATUSES.includes(dto.status)) {
    return { state: "unchanged", dto, eligibility: describeSellerSubmitEligibility(dto) };
  }

  return { state: "other-status", dto, statusLabel: sellerListingStatusLabel(dto.status) };
}

// ---------------------------------------------------------------------------
// Failures
// ---------------------------------------------------------------------------

export type SellerSubmitFailureKind =
  | "unauthenticated"
  | "forbidden"
  | "not-found"
  | "status-conflict"
  | "media-blocked"
  | "invalid-request"
  | "ambiguous";

export interface SellerSubmitFailure {
  kind: SellerSubmitFailureKind;
  /** Backend code when it sent one, otherwise the classification. */
  code: string;
  message: string;
  /** Re-read the detail before saying anything about the outcome. */
  reconcile: boolean;
  /** The page's own reload is the right next step. */
  reload: boolean;
  /** A sign-in affordance is the right next step. */
  signIn: boolean;
}

/**
 * Classifies a failed submission by its actual backend code.
 *
 * A 409 is a definite refusal — `INVALID_TRANSITION` for the status,
 * `NO_MEDIA`/`PRIMARY_*` for the media policy — and its reconcile pass exists
 * only to show the server's current state. Network failures and 5xx answers are
 * ambiguous: the write may have landed, so the caller re-reads and never
 * repeats the POST on its own.
 */
export function describeSellerSubmitFailure(error: unknown): SellerSubmitFailure {
  if (error instanceof ApiError && error.status === 409) {
    const code = typeof error.code === "string" && error.code ? error.code : "INVALID_TRANSITION";

    if (SELLER_SUBMIT_MEDIA_CODES.includes(code)) {
      return {
        kind: "media-blocked",
        code,
        message: sellerSubmitMediaRefusalMessage(code),
        reconcile: true,
        reload: false,
        signIn: false,
      };
    }

    return {
      kind: "status-conflict",
      code,
      message: SELLER_SUBMIT_STATUS_CONFLICT_MESSAGE,
      reconcile: true,
      reload: false,
      signIn: false,
    };
  }

  const kind = classifySellerApiError(error);

  switch (kind) {
    case "unauthenticated":
      return {
        kind: "unauthenticated",
        code: "UNAUTHENTICATED",
        message: SELLER_SUBMIT_AUTH_MESSAGE,
        reconcile: false,
        reload: false,
        signIn: true,
      };
    case "forbidden":
      return {
        kind: "forbidden",
        code: "FORBIDDEN",
        message: SELLER_SUBMIT_FORBIDDEN_MESSAGE,
        reconcile: false,
        reload: false,
        signIn: false,
      };
    case "not-found":
      return {
        kind: "not-found",
        code: "LISTING_NOT_FOUND",
        message: SELLER_SUBMIT_NOT_FOUND_MESSAGE,
        reconcile: false,
        reload: true,
        signIn: false,
      };
    case "validation":
      return {
        kind: "invalid-request",
        code: "INVALID_REQUEST",
        message: SELLER_SUBMIT_INVALID_REQUEST_MESSAGE,
        reconcile: true,
        reload: false,
        signIn: false,
      };
    case "invalid-state":
    case "slug-conflict":
      return {
        kind: "status-conflict",
        code: "INVALID_TRANSITION",
        message: SELLER_SUBMIT_STATUS_CONFLICT_MESSAGE,
        reconcile: true,
        reload: false,
        signIn: false,
      };
    case "network":
    case "server":
    default:
      return {
        kind: "ambiguous",
        code: kind.toUpperCase(),
        message:
          "پاسخ سرور دریافت نشد و نتیجه ارسال دوباره مشخص نیست. وضعیت آگهی از سرور بررسی می‌شود؛ درخواست دوباره به‌صورت خودکار ارسال نمی‌شود.",
        reconcile: true,
        reload: false,
        signIn: false,
      };
  }
}
