/**
 * P4-10.4.2-F — image selection policy for the creation wizard's photo step.
 *
 * The wizard selects images in the browser and compresses them to a data URL;
 * the server upload happens later, from the review step, through
 * `draftWorkflow`/`SellerServerSubmitPanel` (unchanged by this module). This
 * module therefore only decides, in one testable place, which selected files
 * the wizard may accept and what the seller is told about the rest.
 *
 * The limits are the ones the step already enforced, now stated once:
 * 12 images per listing and 12 MiB of raw bytes per file. Accepted formats stay
 * `image/*` (the compression step normalises them to JPEG), so no format that
 * worked before is rejected here.
 *
 * Every rejected file produces a message: the previous implementation dropped
 * unsupported and oversized files without any feedback, which looked exactly
 * like "the upload button does nothing".
 */
import { toPersianDigits } from "../persianDigits";

/** Images the wizard keeps for one listing. */
export const SELLER_IMAGE_MAX_COUNT = 12;
/** Raw bytes accepted for one selected file (before compression). */
export const SELLER_IMAGE_MAX_BYTES = 12 * 1024 * 1024;

const MEGABYTES = Math.round(SELLER_IMAGE_MAX_BYTES / (1024 * 1024));

/**
 * Clicks closer together than this are one gesture (or a double click) and must
 * not request a second native file chooser: browsers honour one chooser per
 * activation, so the extra request is what makes the dialog flicker or vanish.
 */
export const SELLER_IMAGE_PICKER_GUARD_MS = 350;

export const SELLER_IMAGE_MESSAGES = {
  NOT_AN_IMAGE: "فقط فایل تصویری قابل انتخاب است؛ فایل‌های دیگر افزوده نشدند.",
  EMPTY_FILE: "فایل انتخابی خالی است و افزوده نشد.",
  TOO_LARGE: `حجم هر تصویر باید کمتر از ${toPersianDigits(MEGABYTES)} مگابایت باشد.`,
  LIMIT_REACHED: `حداکثر ${toPersianDigits(
    SELLER_IMAGE_MAX_COUNT,
  )} تصویر برای هر آگهی مجاز است؛ برای افزودن تصویر جدید ابتدا یکی از تصاویر را حذف کنید.`,
  ADDED: "تصویر انتخاب شد و به فهرست تصاویر آگهی افزوده شد.",
  LOCKED: "برای این آگهی امکان افزودن تصویر وجود ندارد؛ تصاویر سرور قفل شده‌اند.",
} as const;

export type SellerImageMessageTone = "error" | "success";

export interface SellerImageNotice {
  tone: SellerImageMessageTone;
  text: string;
}

export type SellerImageRejectReason = "not-an-image" | "empty-file" | "too-large" | "limit-reached";

export interface SellerImageSelectionOutcome<T extends SellerImageCandidate = File> {
  /** Files the wizard may add, in selection order. */
  accepted: T[];
  /** Files that were not added, with the rule they broke. */
  rejected: { name: string; reason: SellerImageRejectReason }[];
  /** Visible feedback; `null` when nothing was selected at all. */
  notice: SellerImageNotice | null;
}

/** The fields this decision needs, so a plain object is enough in tests. */
export interface SellerImageCandidate {
  name?: string;
  type?: string;
  size?: number;
}

function fileName(file: SellerImageCandidate, index: number): string {
  return typeof file.name === "string" && file.name ? file.name : `image-${index}`;
}

/**
 * Splits a selection into accepted images and rejected files.
 *
 * `currentCount` is the number of images the wizard already holds, so the
 * per-listing limit is enforced against the resulting collection and never
 * against the size of one selection.
 */
export function resolveSellerImageSelection<T extends SellerImageCandidate>(
  files: readonly T[],
  currentCount: number,
): SellerImageSelectionOutcome<T> {
  const existing = Number.isFinite(currentCount) ? Math.max(0, currentCount) : 0;
  let room = Math.max(0, SELLER_IMAGE_MAX_COUNT - existing);

  if (room === 0) {
    return {
      accepted: [],
      rejected: files.map((file, index) => ({
        name: fileName(file, index),
        reason: "limit-reached" as const,
      })),
      notice: { tone: "error", text: SELLER_IMAGE_MESSAGES.LIMIT_REACHED },
    };
  }

  const accepted: T[] = [];
  const rejected: { name: string; reason: SellerImageRejectReason }[] = [];

  files.forEach((file, index) => {
    const name = fileName(file, index);
    const type = typeof file.type === "string" ? file.type.toLowerCase() : "";
    const size = typeof file.size === "number" ? file.size : 0;

    if (!type.startsWith("image/")) {
      rejected.push({ name, reason: "not-an-image" });
      return;
    }
    if (size <= 0) {
      rejected.push({ name, reason: "empty-file" });
      return;
    }
    if (size > SELLER_IMAGE_MAX_BYTES) {
      rejected.push({ name, reason: "too-large" });
      return;
    }
    if (room === 0) {
      rejected.push({ name, reason: "limit-reached" });
      return;
    }

    room -= 1;
    accepted.push(file);
  });

  if (accepted.length === 0 && rejected.length === 0) {
    return { accepted, rejected, notice: null };
  }

  const reasons = new Set(rejected.map((item) => item.reason));
  const parts: string[] = [];
  if (accepted.length > 0) parts.push(SELLER_IMAGE_MESSAGES.ADDED);
  if (reasons.has("not-an-image")) parts.push(SELLER_IMAGE_MESSAGES.NOT_AN_IMAGE);
  if (reasons.has("empty-file")) parts.push(SELLER_IMAGE_MESSAGES.EMPTY_FILE);
  if (reasons.has("too-large")) parts.push(SELLER_IMAGE_MESSAGES.TOO_LARGE);
  if (reasons.has("limit-reached")) parts.push(SELLER_IMAGE_MESSAGES.LIMIT_REACHED);

  return {
    accepted,
    rejected,
    notice: {
      tone: rejected.length > 0 ? "error" : "success",
      text: parts.join(" "),
    },
  };
}

/** Why the file picker may not be opened right now, if it may not. */
export function sellerImagePickerBlock(
  disabled: boolean,
  currentCount: number,
): SellerImageNotice | null {
  if (disabled) return { tone: "error", text: SELLER_IMAGE_MESSAGES.LOCKED };
  if (currentCount >= SELLER_IMAGE_MAX_COUNT) {
    return { tone: "error", text: SELLER_IMAGE_MESSAGES.LIMIT_REACHED };
  }
  return null;
}
