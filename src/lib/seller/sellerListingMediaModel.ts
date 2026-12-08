/**
 * P4-07.3.3 — seller-side media lifecycle policy for a server-backed listing.
 *
 * The contract is the P4-07.3.2 backend policy
 * (`apps/api/src/marketplace/listings/listing-media.service.ts`):
 *
 * - `POST   /seller/listings/:id/media`            → one image, stored `PENDING`
 * - `PUT    /seller/listings/:id/media/:mediaId/primary` → target must be available
 * - `DELETE /seller/listings/:id/media/:mediaId`   → only `PENDING`, non-primary
 *
 * Upload is accepted by the backend for `DRAFT | PENDING_REVIEW | PUBLISHED | REJECTED`;
 * deletion additionally for `ARCHIVED`; switching the primary image for
 * `DRAFT | PENDING_REVIEW | PUBLISHED | REJECTED`. This UI is deliberately
 * stricter where the product rule is stricter than the endpoint:
 *
 * - a listing under review (`PENDING_REVIEW`) offers no media changes at all while
 *   a moderator is looking at it, so a reviewer never compares against an image
 *   set that changes mid-review;
 * - `SUSPENDED`, `SOLD`, `ARCHIVED`, an unrecognised status and an unreadable
 *   status fail closed: no upload, no primary switch, no deletion;
 * - a `PUBLISHED` listing accepts additional images and a primary switch, which
 *   the backend commits together with the move to `PENDING_REVIEW`.
 *
 * Photos are never approved individually (P4-UNIFIED): they become public when
 * the moderator approves the listing, so every photo change on a published
 * listing sends the whole listing back to review.
 *
 * Nothing here is a permission guess from button visibility: every mutation is
 * re-authorized against a fresh `GET /seller/listings/:id` before it is sent,
 * and when that read fails the caller sends nothing.
 *
 * The backend's own limits are mirrored, not invented: JPEG/PNG/WebP, 8 MiB and
 * 20 images per listing. No URL is ever derived from a media id: the seller DTO
 * carries no usable image URL, so the UI never fabricates one.
 */
import {
  classifySellerApiError,
  fetchSellerListing,
  type SellerApiFailureKind,
  type SellerListing,
  type SellerListingMedia,
} from "../api/sellerListings";
import { isSellerListingDetailPayload } from "./sellerListingDetailModel";
import { sellerListingStatusLabel } from "./sellerListingListModel";

// ---------------------------------------------------------------------------
// Backend limits (mirrored from listing.constants.ts)
// ---------------------------------------------------------------------------

/** `MAX_MEDIA_PER_LISTING`. */
export const SELLER_MEDIA_MAX_PER_LISTING = 20;
/** `MAX_MEDIA_BYTES` — 8 MiB. */
export const SELLER_MEDIA_MAX_BYTES = 8 * 1024 * 1024;
/** `ALLOWED_MEDIA_MIME_TYPES`. */
export const SELLER_MEDIA_ALLOWED_TYPES: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

/** Human-readable form of the limit, used in copy and hints. */
export const SELLER_MEDIA_MAX_BYTES_LABEL = "۸ مگابایت";

// ---------------------------------------------------------------------------
// Status policy
// ---------------------------------------------------------------------------

/** Statuses in which this UI offers media management at all. */
export const SELLER_MEDIA_MANAGEABLE_STATUSES: readonly string[] = [
  "DRAFT",
  "REJECTED",
  "PUBLISHED",
];

export type SellerMediaPolicyReason =
  | "allowed"
  | "under-review"
  | "suspended"
  | "sold"
  | "archived"
  | "unknown-status";

export interface SellerMediaPolicy {
  /** Exact backend status, or `null` when the payload carried none. */
  status: string | null;
  statusLabel: string;
  reason: SellerMediaPolicyReason;
  /** May add an image (still limited by the per-listing count). */
  upload: boolean;
  /** May switch the primary image (the target must also be available). */
  primary: boolean;
  /** May delete a backend-eligible row (must also be `PENDING` and non-primary). */
  delete: boolean;
  /** No media control at all. */
  locked: boolean;
  /** Status-specific explanation; `null` when nothing needs saying. */
  notice: string | null;
}

export const SELLER_MEDIA_REJECTED_NOTICE =
  "این آگهی رد شده است. تصاویر جدید همراه با آگهی و در یک تصمیم بررسی می‌شوند و تا تأیید آگهی عمومی نیستند. برای ارسال دوباره فقط داشتن حداقل یک تصویر لازم است؛ ارسال دوباره فقط با اقدام صریح شما ممکن است.";

export const SELLER_MEDIA_PUBLISHED_NOTICE =
  "این آگهی منتشر شده است. بارگذاری تصویر جدید یا تغییر تصویر اصلی، آگهی را به «در انتظار بررسی» برمی‌گرداند تا مدیر آگهی و همهٔ تصاویر را با هم بررسی کند؛ تا تأیید، آگهی در فهرست عمومی نمایش داده نمی‌شود.";

const LOCKED_NOTICES: Record<SellerMediaPolicyReason, string> = {
  allowed: "",
  "under-review":
    "این آگهی در حال بررسی مدیر است؛ تا پایان بررسی، بارگذاری، حذف یا تغییر تصویر اصلی ممکن نیست.",
  suspended: "این آگهی توسط مدیر تعلیق شده است؛ هیچ تغییری در تصاویر آن مجاز نیست.",
  sold: "این آگهی فروخته شده است و تصاویر آن قابل تغییر نیست.",
  archived: "این آگهی بایگانی شده است و تصاویر آن قابل تغییر نیست.",
  "unknown-status":
    "وضعیت این آگهی قابل تشخیص نیست؛ برای جلوگیری از تغییر نادرست، مدیریت تصاویر غیرفعال است.",
};

function policyReason(status: string | null): SellerMediaPolicyReason {
  switch (status) {
    case "DRAFT":
    case "REJECTED":
    case "PUBLISHED":
      return "allowed";
    case "PENDING_REVIEW":
      return "under-review";
    case "SUSPENDED":
      return "suspended";
    case "SOLD":
      return "sold";
    case "ARCHIVED":
      return "archived";
    default:
      return "unknown-status";
  }
}

/**
 * Decides which media operations this UI offers for the fetched status.
 *
 * An unknown or missing status is never treated as manageable; the backend
 * would answer 409, but failing closed here keeps an unexpected value from ever
 * reaching a write.
 */
export function describeSellerMediaPolicy(dto: { status?: unknown }): SellerMediaPolicy {
  const status = typeof dto.status === "string" ? dto.status : null;
  const reason = policyReason(status);
  const allowed = reason === "allowed";

  return {
    status,
    statusLabel: sellerListingStatusLabel(status),
    reason,
    upload: allowed,
    primary: allowed,
    delete: allowed,
    locked: !allowed,
    notice:
      status === "REJECTED"
        ? SELLER_MEDIA_REJECTED_NOTICE
        : status === "PUBLISHED"
          ? SELLER_MEDIA_PUBLISHED_NOTICE
          : allowed
            ? null
            : LOCKED_NOTICES[reason],
  };
}

// ---------------------------------------------------------------------------
// Per-image actions
// ---------------------------------------------------------------------------

/** The fields the action decision needs; matches `SellerListingMedia`. */
export interface SellerMediaLike {
  id: string;
  status: string | null;
  isPrimary: boolean;
}

export interface SellerMediaRowActions {
  /** The row may become the primary image right now. */
  canSetPrimary: boolean;
  /** The row may be deleted right now (backend-eligible only). */
  canDelete: boolean;
  /** One sentence explaining what the row allows or why nothing is offered. */
  note: string;
}

/**
 * The only backend-eligible deletion target: a `PENDING` image that is not the
 * primary one. Approved and rejected rows are audit evidence and are never
 * deletable from here; a primary image must be replaced before it can go.
 */
export function isSellerMediaDeletable(media: SellerMediaLike): boolean {
  return media.status === "PENDING" && media.isPrimary === false;
}

/**
 * Any available image may become the primary image.
 *
 * Photos are not approved one by one any more, so requiring `APPROVED` would
 * make a newly uploaded hero impossible to select. A `REJECTED` row is legacy
 * per-image evidence and stays out of the picker; the seller uploads a
 * replacement instead.
 */
export function isSellerMediaPrimaryEligible(media: SellerMediaLike): boolean {
  return (
    media.isPrimary === false && (media.status === "PENDING" || media.status === "APPROVED")
  );
}

/**
 * Per-row actions, from the policy and the row's own moderation state.
 *
 * The explanation never claims a permission: it states the backend rule that
 * applies to this row (for example that a rejected image is kept for the
 * moderation record).
 */
export function describeSellerMediaRowActions(
  policy: SellerMediaPolicy,
  media: SellerMediaLike,
): SellerMediaRowActions {
  const status = typeof media.status === "string" ? media.status : null;

  const canSetPrimary = policy.primary && isSellerMediaPrimaryEligible(media);
  const canDelete = policy.delete && isSellerMediaDeletable(media);

  let note: string;
  switch (status) {
    case "APPROVED":
      note = media.isPrimary
        ? "این تصویر اصلی فعلی آگهی است و همراه آگهی تأیید شده است."
        : "این تصویر همراه آگهی تأیید شده است؛ می‌تواند تصویر اصلی شود ولی حذف نمی‌شود.";
      break;
    case "PENDING":
      note = media.isPrimary
        ? "این تصویر اصلی است و با تأیید آگهی عمومی می‌شود؛ تا آن زمان قابل حذف نیست."
        : "این تصویر همراه آگهی بررسی می‌شود؛ تا تأیید آگهی عمومی نیست و فقط تا پیش از بررسی قابل حذف است.";
      break;
    case "REJECTED":
      note =
        "این تصویر در بازبینی قبلی رد شده است؛ قابل حذف نیست و در انتخاب تصویر اصلی هم نمی‌آید. یک تصویر جایگزین بارگذاری کنید.";
      break;
    default:
      note = "وضعیت این تصویر قابل تشخیص نیست؛ اقدامی روی آن انجام نمی‌شود.";
  }

  if (policy.locked) {
    note = policy.notice ?? LOCKED_NOTICES["unknown-status"];
  }

  return { canSetPrimary, canDelete, note };
}

// ---------------------------------------------------------------------------
// Upload validation
// ---------------------------------------------------------------------------

export type SellerMediaUploadCheckCode =
  | "EMPTY_FILE"
  | "STATUS_LOCKED"
  | "LIMIT_REACHED"
  | "UNSUPPORTED_TYPE"
  | "TOO_LARGE";

export const SELLER_MEDIA_UPLOAD_CHECK_MESSAGES: Record<SellerMediaUploadCheckCode, string> = {
  EMPTY_FILE: "فایلی انتخاب نشده است.",
  STATUS_LOCKED: LOCKED_NOTICES["unknown-status"],
  LIMIT_REACHED: `این آگهی به سقف ${SELLER_MEDIA_MAX_PER_LISTING} تصویر رسیده است؛ برای بارگذاری تصویر جدید، ابتدا یک تصویر در انتظار بررسی را حذف کنید.`,
  UNSUPPORTED_TYPE: "فقط تصویر JPEG، PNG یا WebP پذیرفته می‌شود.",
  TOO_LARGE: `حجم این تصویر بیش از ${SELLER_MEDIA_MAX_BYTES_LABEL} است.`,
};

export type SellerMediaUploadCheck =
  | { ok: true }
  | { ok: false; code: SellerMediaUploadCheckCode; message: string };

export interface SellerMediaUploadCandidate {
  type?: string;
  size?: number;
}

/**
 * Checks a selected file against the backend's actual limits before anything is
 * sent. The server validates the bytes again; this only avoids an upload that
 * is already known to be rejected.
 */
export function validateSellerMediaFile(
  file: SellerMediaUploadCandidate,
  options: { mediaCount: number; policy: SellerMediaPolicy },
): SellerMediaUploadCheck {
  if (!file || (typeof file.size === "number" && file.size <= 0)) {
    return {
      ok: false,
      code: "EMPTY_FILE",
      message: SELLER_MEDIA_UPLOAD_CHECK_MESSAGES.EMPTY_FILE,
    };
  }

  if (!options.policy.upload) {
    return {
      ok: false,
      code: "STATUS_LOCKED",
      message: options.policy.notice ?? SELLER_MEDIA_UPLOAD_CHECK_MESSAGES.STATUS_LOCKED,
    };
  }

  if (options.mediaCount >= SELLER_MEDIA_MAX_PER_LISTING) {
    return {
      ok: false,
      code: "LIMIT_REACHED",
      message: SELLER_MEDIA_UPLOAD_CHECK_MESSAGES.LIMIT_REACHED,
    };
  }

  const type = typeof file.type === "string" ? file.type.toLowerCase() : "";
  if (!SELLER_MEDIA_ALLOWED_TYPES.includes(type)) {
    return {
      ok: false,
      code: "UNSUPPORTED_TYPE",
      message: SELLER_MEDIA_UPLOAD_CHECK_MESSAGES.UNSUPPORTED_TYPE,
    };
  }

  if (typeof file.size === "number" && file.size > SELLER_MEDIA_MAX_BYTES) {
    return {
      ok: false,
      code: "TOO_LARGE",
      message: SELLER_MEDIA_UPLOAD_CHECK_MESSAGES.TOO_LARGE,
    };
  }

  return { ok: true };
}

// ---------------------------------------------------------------------------
// Fresh detail read
// ---------------------------------------------------------------------------

export type SellerMediaFreshDetail =
  | { ok: true; dto: SellerListing }
  | { ok: false; error: unknown };

/**
 * Reads the full server detail immediately before a risky mutation.
 *
 * A failure — transport, status code or a payload for another listing — is
 * reported as `ok: false` and the caller must send nothing. This function never
 * writes and never retries.
 */
export async function readFreshSellerMediaDetail(
  listingId: string,
  fetchDetail: (listingId: string) => Promise<SellerListing> = fetchSellerListing,
): Promise<SellerMediaFreshDetail> {
  try {
    const dto = await fetchDetail(listingId);
    if (!isSellerListingDetailPayload(dto, listingId)) {
      return { ok: false, error: new Error("unreadable listing detail") };
    }
    return { ok: true, dto };
  } catch (error) {
    return { ok: false, error };
  }
}

// ---------------------------------------------------------------------------
// Failures
// ---------------------------------------------------------------------------

export type SellerMediaOperation = "upload" | "primary" | "delete";

export interface SellerMediaFailure {
  kind: SellerApiFailureKind | "ambiguous" | "conflict";
  message: string;
  /**
   * The write may or may not have landed. The caller re-reads (GET only) and
   * never repeats the request on its own.
   */
  ambiguous: boolean;
  /** The page's own reload path is the right next step. */
  reload: boolean;
}

export const SELLER_MEDIA_REFRESH_FAILED_MESSAGE =
  "وضعیت تازه آگهی از سرور خوانده نشد؛ برای جلوگیری از تغییر نادرست، هیچ اقدامی انجام نشد. صفحه آگهی را دوباره بارگذاری کنید.";

const AMBIGUOUS_MESSAGES: Record<SellerMediaOperation, string> = {
  upload:
    "نتیجه بارگذاری تصویر مشخص نیست. برای جلوگیری از ساخت تصویر تکراری، درخواست دوباره ارسال نمی‌شود؛ وضعیت سرور به‌روزرسانی می‌شود.",
  primary:
    "نتیجه تغییر تصویر اصلی مشخص نیست. درخواست دوباره ارسال نمی‌شود؛ وضعیت سرور به‌روزرسانی می‌شود.",
  delete:
    "نتیجه حذف تصویر مشخص نیست. درخواست دوباره ارسال نمی‌شود؛ وضعیت سرور به‌روزرسانی می‌شود.",
};

const CONFLICT_MESSAGES: Record<SellerMediaOperation, string> = {
  upload:
    "سرور بارگذاری را نپذیرفت؛ ممکن است وضعیت آگهی یا تعداد تصاویر تغییر کرده باشد. وضعیت تازه از سرور خوانده می‌شود.",
  primary:
    "سرور تغییر تصویر اصلی را نپذیرفت؛ ممکن است وضعیت آگهی یا تأیید تصویر تغییر کرده باشد. وضعیت تازه از سرور خوانده می‌شود.",
  delete:
    "سرور حذف این تصویر را نپذیرفت؛ فقط تصویر در انتظار بررسی که تصویر اصلی نیست قابل حذف است. وضعیت تازه از سرور خوانده می‌شود.",
};

/**
 * Classifies a failed media mutation without turning it into success.
 *
 * A 409 is a definite refusal, so its re-read only exists to show the server's
 * current state. Transport failures and 5xx answers are ambiguous: the write
 * may have landed, so the caller re-reads and never resends automatically.
 */
export function describeSellerMediaFailure(
  error: unknown,
  operation: SellerMediaOperation,
): SellerMediaFailure {
  const kind = classifySellerApiError(error);

  switch (kind) {
    case "unauthenticated":
      return {
        kind,
        message: "نشست شما معتبر نیست؛ برای تغییر تصاویر دوباره وارد حساب خود شوید.",
        ambiguous: false,
        reload: false,
      };
    case "forbidden":
      return {
        kind,
        message: "این حساب اجازه تغییر تصاویر این آگهی را ندارد.",
        ambiguous: false,
        reload: false,
      };
    case "not-found":
      return {
        kind,
        message: "این آگهی یا تصویر پیدا نشد؛ صفحه آگهی را دوباره بارگذاری کنید.",
        ambiguous: false,
        reload: true,
      };
    case "media-too-large":
      return {
        kind,
        message: SELLER_MEDIA_UPLOAD_CHECK_MESSAGES.TOO_LARGE,
        ambiguous: false,
        reload: false,
      };
    case "media-unsupported":
    case "validation":
      return {
        kind,
        message:
          operation === "upload"
            ? "این تصویر پذیرفته نشد. فقط JPEG، PNG یا WebP با ابعاد معتبر و حداکثر ۸ مگابایت مجاز است."
            : "درخواست پذیرفته نشد؛ وضعیت آگهی را دوباره بررسی کنید.",
        ambiguous: false,
        reload: false,
      };
    case "media-unavailable":
      return {
        kind,
        message: "ذخیره‌سازی تصویر در سرور موقتاً در دسترس نیست؛ کمی بعد دوباره تلاش کنید.",
        ambiguous: false,
        reload: false,
      };
    case "invalid-state":
    case "slug-conflict":
      return {
        kind: "conflict",
        message: CONFLICT_MESSAGES[operation],
        ambiguous: false,
        reload: false,
      };
    case "network":
    case "server":
    default:
      return {
        kind: "ambiguous",
        message: AMBIGUOUS_MESSAGES[operation],
        ambiguous: true,
        reload: false,
      };
  }
}

// ---------------------------------------------------------------------------
// Copy
// ---------------------------------------------------------------------------

export const SELLER_MEDIA_MANAGER_TITLE = "تصاویر سرور";

export const SELLER_MEDIA_MANAGER_HINT =
  "هر تصویر جداگانه توسط مدیر بررسی می‌شود. وضعیت بررسی، تصویر اصلی و اقدام‌های مجاز از وضعیت تأییدشده سرور خوانده می‌شود و پیش از هر تغییر، آگهی دوباره از سرور خوانده می‌شود.";

export const SELLER_MEDIA_EMPTY_LABEL = "تصویری برای این آگهی ثبت نشده است.";

export const SELLER_MEDIA_UPLOAD_TITLE = "بارگذاری تصویر جدید";
export const SELLER_MEDIA_UPLOAD_LABEL = "بارگذاری تصویر انتخاب‌شده";
export const SELLER_MEDIA_UPLOADING_LABEL = "در حال بارگذاری تصویر…";
export const SELLER_MEDIA_UPLOAD_HINT =
  "هر بار یک تصویر. فرمت‌های مجاز: JPEG، PNG و WebP؛ حداکثر ۸ مگابایت برای هر تصویر.";
export const SELLER_MEDIA_FILE_INPUT_LABEL = "انتخاب فایل تصویر";
export const SELLER_MEDIA_REFRESHING_LABEL = "در حال خواندن وضعیت سرور…";
export const SELLER_MEDIA_SET_PRIMARY_LABEL = "انتخاب به‌عنوان تصویر اصلی";
export const SELLER_MEDIA_SETTING_PRIMARY_LABEL = "در حال تغییر تصویر اصلی…";
export const SELLER_MEDIA_DELETE_LABEL = "حذف تصویر";
export const SELLER_MEDIA_DELETING_LABEL = "در حال حذف تصویر…";

export const SELLER_MEDIA_LIMIT_REACHED_LABEL = `این آگهی به سقف ${SELLER_MEDIA_MAX_PER_LISTING} تصویر رسیده است؛ برای بارگذاری تصویر جدید ابتدا یک تصویر در انتظار بررسی را حذف کنید.`;

export const SELLER_MEDIA_DELETE_CONFIRM_TITLE = "تأیید حذف تصویر";
export const SELLER_MEDIA_DELETE_CONFIRM_MESSAGE =
  "این تصویر هنوز بررسی نشده است و از سرور حذف می‌شود. حذف قابل بازگشت نیست و فایل تصویر هم پاک می‌شود. تصاویر تأییدشده یا ردشده قابل حذف نیستند.";
export const SELLER_MEDIA_DELETE_CONFIRM_LABEL = "بله، تصویر حذف شود";
export const SELLER_MEDIA_DELETE_CANCEL_LABEL = "انصراف";

export const SELLER_MEDIA_UPLOAD_SUCCESS_MESSAGE =
  "تصویر در سرور بارگذاری شد و در انتظار بررسی مدیر است. تا تأیید نشود در صفحه عمومی نمایش داده نمی‌شود.";
export const SELLER_MEDIA_UPLOAD_PUBLISHED_MESSAGE =
  "تصویر جدید در سرور بارگذاری شد و در انتظار بررسی است؛ تصویر در انتظار بررسی در صفحه عمومی نمایش داده نمی‌شود.";
export const SELLER_MEDIA_UPLOADED_UNVERIFIED_MESSAGE =
  "بارگذاری انجام شد اما وضعیت تازه آگهی از سرور خوانده نشد؛ صفحه آگهی را دوباره بارگذاری کنید تا تصاویر تأییدشده نمایش داده شوند.";
export const SELLER_MEDIA_PRIMARY_SUCCESS_MESSAGE =
  "تصویر اصلی تغییر کرد و وضعیت تازه از سرور خوانده شد.";
export const SELLER_MEDIA_PRIMARY_PUBLISHED_MESSAGE =
  "تصویر اصلی تغییر کرد و آگهی برای بررسی دوباره به «در انتظار بررسی» منتقل شد؛ تا تأیید مدیر در صفحه عمومی نمایش داده نمی‌شود.";
export const SELLER_MEDIA_PRIMARY_UNVERIFIED_MESSAGE =
  "درخواست تغییر تصویر اصلی ارسال شد اما وضعیت تازه از سرور خوانده نشد. درخواست خودکار تکرار نمی‌شود؛ صفحه آگهی را دوباره بارگذاری کنید.";
export const SELLER_MEDIA_DELETE_SUCCESS_MESSAGE =
  "تصویر در انتظار بررسی حذف شد و وضعیت تازه از سرور خوانده شد.";
export const SELLER_MEDIA_DELETE_UNVERIFIED_MESSAGE =
  "درخواست حذف ارسال شد اما وضعیت تازه از سرور خوانده نشد. درخواست خودکار تکرار نمی‌شود؛ صفحه آگهی را دوباره بارگذاری کنید.";

/** Upload result copy depends on whether the listing is live. */
export function sellerMediaUploadSuccessMessage(wasPublished: boolean): string {
  return wasPublished
    ? SELLER_MEDIA_UPLOAD_PUBLISHED_MESSAGE
    : SELLER_MEDIA_UPLOAD_SUCCESS_MESSAGE;
}

/** Media the DTO reports, tolerant of an unexpected collection shape. */
export function sellerMediaRows(dto: { media?: unknown }): SellerListingMedia[] {
  return Array.isArray(dto.media)
    ? dto.media.filter(
        (row): row is SellerListingMedia =>
          !!row && typeof row === "object" && typeof (row as SellerListingMedia).id === "string",
      )
    : [];
}
