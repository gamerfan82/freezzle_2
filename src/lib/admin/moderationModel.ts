/**
 * Presentation rules for the server-backed moderation UI (P4-09.2).
 *
 * Pure functions only: no React, no storage, no fabricated fallbacks. Unknown
 * statuses keep an explicit label instead of being mapped to a friendlier one.
 */
import { ApiError } from "../api/client";
import {
  CURRENCY_LABELS,
  formatAtomicAmount,
  type CurrencyCode,
} from "../money";
import type {
  AdminListingDetail,
  AdminListingPrice,
  AdminMedia,
  AdminModerationAction,
  AdminModerationActionType,
  AdminModerationStatus,
  AdminQueueStatus,
} from "../api/adminModeration";

export const REJECTION_REASON_MAX_LENGTH = 1000;

export interface QueueTab {
  status: Extract<AdminQueueStatus, "PENDING_REVIEW" | "DRAFT" | "REJECTED">;
  label: string;
  description: string;
}

/** Only the three approved v1 tabs, in product order. */
export const QUEUE_TABS: readonly QueueTab[] = [
  {
    status: "PENDING_REVIEW",
    label: "در انتظار بررسی",
    description: "آگهی‌هایی که فروشنده برای انتشار فرستاده است.",
  },
  {
    status: "DRAFT",
    label: "پیش‌نویس‌ها",
    description:
      "پیش‌نویس‌ها فقط برای مشاهده‌اند؛ تصمیم تأیید یا رد فقط روی آگهی‌های در انتظار بررسی انجام می‌شود.",
  },
  {
    status: "REJECTED",
    label: "ردشده‌ها",
    description:
      "آگهی ردشده تا ارسال دوبارهٔ فروشنده در صف بررسی برنمی‌گردد؛ تصمیم تازه فقط پس از ارسال دوباره ممکن است.",
  },
];

export const STATUS_LABELS: Record<AdminModerationStatus, string> = {
  DRAFT: "پیش‌نویس",
  PENDING_REVIEW: "در انتظار بررسی",
  PUBLISHED: "منتشرشده",
  REJECTED: "ردشده",
  SUSPENDED: "معلق",
  SOLD: "فروخته‌شده",
  ARCHIVED: "بایگانی‌شده",
};

export const UNKNOWN_STATUS_LABEL = "وضعیت نامشخص";

export function statusLabel(value: unknown): string {
  return typeof value === "string" && value in STATUS_LABELS
    ? STATUS_LABELS[value as AdminModerationStatus]
    : UNKNOWN_STATUS_LABEL;
}

export const MEDIA_STATUS_LABELS: Record<AdminMedia["status"], string> = {
  PENDING: "در انتظار بررسی",
  APPROVED: "تأییدشده",
  REJECTED: "ردشده",
};

export function mediaStatusLabel(value: unknown): string {
  return typeof value === "string" && value in MEDIA_STATUS_LABELS
    ? MEDIA_STATUS_LABELS[value as AdminMedia["status"]]
    : UNKNOWN_STATUS_LABEL;
}

export const ACTION_LABELS: Record<AdminModerationActionType, string> = {
  APPROVE: "تأیید آگهی",
  REJECT: "رد آگهی",
  SUSPEND: "تعلیق آگهی",
  RESTORE: "بازگردانی آگهی",
  ARCHIVE: "بایگانی آگهی",
  UNARCHIVE: "خروج از بایگانی",
  MARK_SOLD: "ثبت فروش",
  APPROVE_MEDIA: "تأیید تصویر",
  REJECT_MEDIA: "رد تصویر",
};

export function actionLabel(value: unknown): string {
  return typeof value === "string" && value in ACTION_LABELS
    ? ACTION_LABELS[value as AdminModerationActionType]
    : "اقدام نامشخص";
}

/**
 * Tehran/Jalali timestamp with time, matching the seller panel convention.
 * `null` for a missing or invalid value — never a browser-local guess.
 */
const TIMESTAMP_FORMAT = new Intl.DateTimeFormat("fa-IR", {
  timeZone: "Asia/Tehran",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatModerationTimestamp(iso: unknown): string | null {
  if (typeof iso !== "string" || iso === "") return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return TIMESTAMP_FORMAT.format(date);
  } catch {
    return null;
  }
}

const NUMBER_FORMAT = new Intl.NumberFormat("fa-IR");

export function formatModerationNumber(value: number): string {
  return NUMBER_FORMAT.format(value);
}

/** Exact server amount; no conversion, no floating-point arithmetic. */
export function formatModerationPrice(price: AdminListingPrice): string {
  if (price.amount === null) {
    return price.negotiable ? "توافقی" : "قیمت ثبت نشده";
  }

  const formatted = formatAtomicAmount(price.amount, price.currency as CurrencyCode);
  if (formatted === null) return "قیمت نامعتبر";

  const label = CURRENCY_LABELS[price.currency as CurrencyCode] ?? price.currency;
  const suffix = price.negotiable ? " (توافقی)" : "";
  return `${formatted} ${label}${suffix}`;
}

export function formatMediaSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes < 1024) return `${formatModerationNumber(bytes)} بایت`;
  if (bytes < 1024 * 1024) return `${formatModerationNumber(Math.round(bytes / 1024))} کیلوبایت`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} مگابایت`;
}

export function formatDimensions(media: Pick<AdminMedia, "width" | "height">): string | null {
  if (media.width === null || media.height === null) return null;
  return `${formatModerationNumber(media.width)}×${formatModerationNumber(media.height)}`;
}

export function shortId(value: string): string {
  return value.length > 8 ? `${value.slice(0, 8)}…` : value;
}

export function isOwnListing(listing: Pick<AdminListingDetail, "seller">, userId: string | null): boolean {
  return userId !== null && listing.seller.id === userId;
}

/**
 * Can this photo actually be displayed to the moderator?
 *
 * This is a preview capability check, not an approval gate: photos are never
 * approved or rejected on their own. A purged row or a row without a stored
 * object cannot be inspected, and the UI says so explicitly.
 */
export function isMediaPreviewable(media: AdminMedia): boolean {
  return media.purged === false && media.url !== null;
}

/** The exact version marker echoed back with approve/reject. */
export function contentVersionOf(detail: Pick<AdminListingDetail, "contentUpdatedAt">): string {
  return detail.contentUpdatedAt;
}

export interface ReasonValidation {
  ok: boolean;
  reason?: string;
  error?: string;
}

/** Required, trimmed, 1–1000 characters; the same bound as the backend. */
export function validateRejectionReason(value: string): ReasonValidation {
  const reason = value.trim();
  if (reason.length === 0) {
    return { ok: false, error: "دلیل رد را بنویسید." };
  }
  if (reason.length > REJECTION_REASON_MAX_LENGTH) {
    return { ok: false, error: "دلیل رد نمی‌تواند بیشتر از ۱۰۰۰ کاراکتر باشد." };
  }
  return { ok: true, reason };
}

/** Maps a backend failure to actionable Persian copy. */
export function moderationErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "نشست شما منقضی شده است؛ دوباره وارد شوید.";
    if (error.status === 403) {
      return error.code === "SELF_MODERATION_FORBIDDEN"
        ? "آگهی خودتان را نمی‌توانید بررسی کنید."
        : "دسترسی مدیر لازم است.";
    }
    if (error.status === 404) return "آگهی یا تصویر موردنظر پیدا نشد.";
    if (error.status === 429) return "درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.";
    if (error.status >= 500) return "سرور موقتاً در دسترس نیست؛ دوباره تلاش کنید.";

    switch (error.code) {
      case "CONTENT_CHANGED":
        return "محتوای آگهی پس از باز کردن شما تغییر کرده است. نسخه تازه را بازخوانی کنید.";
      case "INVALID_TRANSITION":
        return "وضعیت این مورد تغییر کرده است. وضعیت تازه را بازخوانی کنید.";
      case "NO_MEDIA":
        return "این آگهی هیچ تصویری ندارد؛ تأیید آن ممکن نیست.";
      case "MEDIA_UNAVAILABLE":
        return "فایل یکی از تصاویر این آگهی در دسترس نیست؛ تا زمانی که همهٔ تصاویر قابل بررسی نباشند تأیید ممکن نیست.";
      case "SELF_MODERATION_FORBIDDEN":
        return "آگهی خودتان را نمی‌توانید بررسی کنید.";
      case "FORBIDDEN":
        return "دسترسی مدیر لازم است.";
      case "INVALID":
      case "FILTER_MISMATCH":
        return "فهرست صفحه‌بندی منقضی شده است؛ از ابتدا بارگذاری کنید.";
      default:
        return error.message || "درخواست انجام نشد.";
    }
  }

  if (error instanceof Error && error.name === "AbortError") {
    return "درخواست لغو شد.";
  }

  return "ارتباط با سرور برقرار نشد؛ نتیجه نامشخص است. وضعیت را بازخوانی کنید.";
}

/** Audit rows newer than the version the moderator opened indicate drift. */
export function contentChangedSince(
  detail: Pick<AdminListingDetail, "contentUpdatedAt">,
  reviewedVersion: string,
): boolean {
  return detail.contentUpdatedAt !== reviewedVersion;
}

export function auditStatusTransition(action: AdminModerationAction): string {
  if (action.fromStatus === null && action.toStatus === null) return "—";
  if (action.fromStatus === null) return statusLabel(action.toStatus);
  if (action.toStatus === null) return statusLabel(action.fromStatus);
  if (action.fromStatus === action.toStatus) return statusLabel(action.fromStatus);
  return `${statusLabel(action.fromStatus)} ← ${statusLabel(action.toStatus)}`;
}
