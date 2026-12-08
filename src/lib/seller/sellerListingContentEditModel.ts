/**
 * P4-06.8.4 — content editing of an existing server-backed listing.
 *
 * The contract is `PATCH /seller/listings/:id/content`
 * (`apps/api/src/marketplace/http/dto/seller-listing-request.dto.ts` →
 * `UpdateListingContentDto`, applied by `ListingService.updateContent`):
 *
 * - every field is optional and only present keys are written, so `null`
 *   clears a nullable field while an absent key leaves the stored value alone;
 * - `attributes` is a *replace-only* bag, so it is never sent here: omitting it
 *   keeps the stored attributes exactly as they are;
 * - `cityId`, `freeZoneId`, `slug`, `status`, `price*` and `mileageKm` are not
 *   part of this endpoint. Location is immutable and commercial fields belong to
 *   the commercial endpoint, so none of them can be emitted from this module;
 * - only `DRAFT`, `PENDING_REVIEW`, `PUBLISHED` and `REJECTED` are editable;
 *   anything else (including an unknown status) is refused before a request.
 *
 * The baseline is always the fetched `SellerListing`. Nothing here reads local
 * listings, localStorage or the list cache, and the backend UUID is the only id
 * ever used — never the public slug and never a local `my-…` id.
 *
 * A stored id is never normalized away: `bodyTypeId` is emitted only when the
 * seller actually selected or cleared it, an id the active catalogue does not
 * offer is preserved by omission (the backend keeps it, including a deactivated
 * row), and a category change that would invalidate the stored body type is
 * refused until the seller decides explicitly (see
 * `describeSellerContentBodyTypeReview`).
 *
 * There is no optimistic-concurrency token on the server, so an ambiguous PATCH
 * (network error, 5xx, unreadable reply) is never retried blindly: the caller
 * re-reads the detail and compares the intended values with what the server now
 * reports (`reconcileSellerContentUpdate`).
 */
import { ApiError } from "../api/client";
import {
  classifySellerApiError,
  fetchSellerListing,
  type SellerListing,
  type SellerListingCondition,
  type SellerListingFuelType,
  type SellerListingTransmission,
  type UpdateSellerListingContentInput,
} from "../api/sellerListings";
import { looksLikeUuid } from "../catalogMapping";
import type { SellerFlowLocalReason } from "./draftWorkflow";
import { isSellerListingDetailPayload, type SellerListingDetailError } from "./sellerListingDetailModel";
import {
  sellerListingStatusLabel,
  type SellerListingsErrorKind,
} from "./sellerListingListModel";

// ---------------------------------------------------------------------------
// Backend limits (mirrored from the DTO / listing constants)
// ---------------------------------------------------------------------------

/** `LISTING_TITLE_MAX_CODE_POINTS` in `search/persian-normalizer.ts`. */
export const SELLER_CONTENT_TITLE_MAX_CODE_POINTS = 140;
/** `LISTING_DESCRIPTION_MAX_LENGTH` in the seller request DTO. */
export const SELLER_CONTENT_DESCRIPTION_MAX_CODE_POINTS = 5000;
/** `LISTING_COLOR_MAX_LENGTH` in `listing.constants.ts`. */
export const SELLER_CONTENT_COLOR_MAX_CODE_POINTS = 40;
export const SELLER_CONTENT_MIN_YEAR = 1300;
export const SELLER_CONTENT_MAX_YEAR = 2100;

/** Code points, not UTF-16 units: an emoji or a Persian letter is one. */
export function countSellerContentCodePoints(value: string): number {
  return Array.from(value).length;
}

/** The DTO's own `@IsEnum` sets. Nothing outside these is ever selectable. */
export const SELLER_CONTENT_SUPPORTED_CONDITIONS: readonly SellerListingCondition[] = [
  "NEW",
  "USED",
];

export const SELLER_CONTENT_SUPPORTED_TRANSMISSIONS: readonly SellerListingTransmission[] = [
  "MANUAL",
  "AUTOMATIC",
];

export const SELLER_CONTENT_SUPPORTED_FUEL_TYPES: readonly SellerListingFuelType[] = [
  "PETROL",
  "DIESEL",
  "HYBRID",
  "ELECTRIC",
  "CNG",
  "LPG",
];

// ---------------------------------------------------------------------------
// Status eligibility
// ---------------------------------------------------------------------------

/**
 * `EDITABLE_STATUSES` in `listing.service.ts`. `SUSPENDED` is absent because a
 * moderator suspended the listing, and `SOLD`/`ARCHIVED` are frozen records.
 */
export const SELLER_CONTENT_EDITABLE_STATUSES: readonly string[] = [
  "DRAFT",
  "PENDING_REVIEW",
  "PUBLISHED",
  "REJECTED",
];

/** Listed for the UI's benefit only; they are simply "not editable" here. */
export const SELLER_CONTENT_READ_ONLY_STATUSES: readonly string[] = [
  "SUSPENDED",
  "SOLD",
  "ARCHIVED",
];

export const SELLER_CONTENT_PUBLISHED_NOTICE =
  "این آگهی منتشرشده است. با ذخیره تغییرات، برای بازبینی مجدد به وضعیت «در انتظار بررسی» منتقل می‌شود و تا تأیید دوباره در صفحه عمومی نمایش داده نمی‌شود.";

export const SELLER_CONTENT_REJECTED_NOTICE =
  "این آگهی رد شده است. تغییرات محتوا ذخیره می‌شود، اما با این ویرایش وضعیت بررسی تغییر نمی‌کند و دلیل رد شدن هم پاک نمی‌شود؛ آگهی تا زمانی که خودتان «ارسال دوباره برای بررسی» را انجام ندهید ردشده می‌ماند.";

export type SellerContentEditabilityReason =
  | "editable"
  | "read-only-status"
  | "unknown-status";

export interface SellerContentEditability {
  editable: boolean;
  /** Exact backend status, or `null` when the payload carried none. */
  status: string | null;
  statusLabel: string;
  reason: SellerContentEditabilityReason;
  /** Persian explanation for the UI; `null` when nothing needs saying. */
  notice: string | null;
}

/**
 * Decides whether content may be edited, from the fetched status only.
 *
 * An unknown (or missing) status fails closed: no form and no request. The
 * backend would answer 409 anyway, but refusing locally keeps an unexpected
 * value from ever reaching a write.
 */
export function describeSellerContentEditability(dto: {
  status?: unknown;
}): SellerContentEditability {
  const status = typeof dto.status === "string" ? dto.status : null;
  const statusLabel = sellerListingStatusLabel(status);

  if (status !== null && SELLER_CONTENT_EDITABLE_STATUSES.includes(status)) {
    return {
      editable: true,
      status,
      statusLabel,
      reason: "editable",
      notice:
        status === "PUBLISHED"
          ? SELLER_CONTENT_PUBLISHED_NOTICE
          : status === "REJECTED"
            ? SELLER_CONTENT_REJECTED_NOTICE
            : null,
    };
  }

  if (status !== null && SELLER_CONTENT_READ_ONLY_STATUSES.includes(status)) {
    return {
      editable: false,
      status,
      statusLabel,
      reason: "read-only-status",
      notice: `این آگهی در وضعیت «${statusLabel}» است و محتوای آن قابل ویرایش نیست.`,
    };
  }

  return {
    editable: false,
    status,
    statusLabel,
    reason: "unknown-status",
    notice: "وضعیت این آگهی قابل تشخیص نیست؛ برای جلوگیری از تغییر نادرست، ویرایش محتوا غیرفعال است.",
  };
}

/**
 * Access states for a session that may not use the seller endpoints at all.
 * Only a regular `USER` reaches the editor; the message never reveals what
 * exists on the server.
 */
export function describeSellerContentEditEligibility(
  reason: SellerFlowLocalReason,
): SellerListingDetailError {
  switch (reason) {
    case "session-initializing":
    case "unauthenticated":
      return {
        kind: "unauthenticated",
        title: "نشست شما معتبر نیست",
        message: "برای ویرایش این آگهی وارد حساب خود شوید.",
        retryable: false,
      };
    case "dealer-session":
      return {
        kind: "forbidden",
        title: "دسترسی مجاز نیست",
        message: "ویرایش آگهی‌های سرور فقط برای حساب کاربری عادی است.",
        retryable: false,
      };
    default:
      return {
        kind: "forbidden",
        title: "دسترسی مجاز نیست",
        message: "این حساب اجازه ویرایش آگهی‌های سرور را ندارد.",
        retryable: false,
      };
  }
}

// ---------------------------------------------------------------------------
// Form values
// ---------------------------------------------------------------------------

/**
 * Sentinels for a select whose stored value has no equivalent option.
 *
 * `CLEAR` means "the seller chose to remove the value" (`null` on the wire);
 * `KEEP` means "the server value is not representable here and must survive
 * untouched", so it is always omitted from the payload.
 */
export const SELLER_CONTENT_CLEAR = "__clear__";
export const SELLER_CONTENT_KEEP = "__keep__";

export interface SellerContentFormValues {
  title: string;
  description: string;
  condition: string;
  year: string;
  transmission: string;
  fuelType: string;
  color: string;
  categoryId: string;
  makeId: string;
  modelId: string;
  bodyTypeId: string;
}

function textOrEmpty(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** A set enum value keeps its own option; an unrepresentable one is `KEEP`. */
function initialEnumValue(
  value: string | null,
  supported: readonly string[],
): string {
  if (value === null) return SELLER_CONTENT_CLEAR;
  return supported.includes(value) ? value : SELLER_CONTENT_KEEP;
}

/**
 * Seeds the form from the fetched DTO.
 *
 * Every control starts on the stored value, so an untouched field compares
 * equal to the baseline and is omitted from the PATCH. A stored enum value the
 * form cannot represent starts as `KEEP` instead of being silently replaced by
 * a different value.
 */
export function toSellerContentFormValues(dto: SellerListing): SellerContentFormValues {
  const transmission = typeof dto.transmission === "string" ? dto.transmission : null;
  const fuelType = typeof dto.fuelType === "string" ? dto.fuelType : null;

  return {
    title: textOrEmpty(dto.title),
    description: textOrEmpty(dto.description),
    condition: textOrEmpty(dto.condition),
    year: typeof dto.year === "number" && Number.isFinite(dto.year) ? String(dto.year) : "",
    transmission: initialEnumValue(transmission, SELLER_CONTENT_SUPPORTED_TRANSMISSIONS),
    fuelType: initialEnumValue(fuelType, SELLER_CONTENT_SUPPORTED_FUEL_TYPES),
    color: textOrEmpty(dto.color),
    categoryId: textOrEmpty(dto.categoryId),
    makeId: textOrEmpty(dto.makeId),
    modelId: textOrEmpty(dto.modelId),
    // A stored UUID is kept verbatim, even when the active catalogue does not
    // list it: the select synthesizes a "keep current" option for it, so an
    // unavailable value is never converted into an explicit clear.
    bodyTypeId:
      typeof dto.bodyTypeId === "string" && dto.bodyTypeId !== ""
        ? dto.bodyTypeId
        : SELLER_CONTENT_CLEAR,
  };
}

/**
 * A stored `typeId` cannot be changed safely: the edit payload is not a
 * taxonomy picker, and the server requires a type to belong to its category. So
 * a category change would either be rejected (mismatch) or need the type
 * discarded. Both are refused here, and the value is preserved by omission.
 */
export function sellerContentCategoryLockNotice(dto: { typeId?: unknown }): string | null {
  return typeof dto.typeId === "string" && dto.typeId !== ""
    ? "این آگهی «نوع خودرو»ی ثبت‌شده دارد؛ در این مرحله دسته‌بندی قابل تغییر نیست و مقدار فعلی آن حفظ می‌شود."
    : null;
}

// ---------------------------------------------------------------------------
// Payload mapping
// ---------------------------------------------------------------------------

export type SellerContentField =
  | "title"
  | "description"
  | "condition"
  | "year"
  | "transmission"
  | "fuelType"
  | "color"
  | "categoryId"
  | "makeId"
  | "modelId"
  | "bodyTypeId";

export const SELLER_CONTENT_FIELDS: readonly SellerContentField[] = [
  "title",
  "description",
  "condition",
  "year",
  "transmission",
  "fuelType",
  "color",
  "categoryId",
  "makeId",
  "modelId",
  "bodyTypeId",
];

export const SELLER_CONTENT_FIELD_LABELS: Record<SellerContentField, string> = {
  title: "عنوان",
  description: "توضیحات",
  condition: "وضعیت خودرو",
  year: "سال ساخت",
  transmission: "گیربکس",
  fuelType: "سوخت",
  color: "رنگ بدنه",
  categoryId: "دسته‌بندی",
  makeId: "برند",
  modelId: "مدل",
  bodyTypeId: "نوع بدنه",
};

export type SellerContentFieldErrorCode =
  | "REQUIRED"
  | "TOO_LONG"
  | "OUT_OF_RANGE"
  | "INVALID_NUMBER"
  | "UNSUPPORTED_VALUE"
  | "INVALID_UUID"
  | "TYPE_LOCKED"
  | "BODY_TYPE_CATEGORY_MISMATCH"
  | "BODY_TYPE_UNVERIFIED";

export interface SellerContentFieldError {
  field: SellerContentField;
  code: SellerContentFieldErrorCode;
}

export type SellerContentPatchResult =
  | { ok: true; payload: UpdateSellerListingContentInput; changed: SellerContentField[] }
  | { ok: false; reason: "invalid"; errors: SellerContentFieldError[] }
  | { ok: false; reason: "no-changes" };

/** Digits only: the control may receive Persian or Arabic-Indic digits. */
function normalizeDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

interface NullableResolution {
  changed: boolean;
  next: string | null;
  error: SellerContentFieldErrorCode | null;
}

/** `null`, an empty control and `CLEAR` all mean "no value"; `KEEP` is omitted. */
function resolveNullable(
  formValue: string,
  baseline: string | null,
  supported: readonly string[],
): NullableResolution {
  if (formValue === SELLER_CONTENT_KEEP) return { changed: false, next: null, error: null };

  const next = formValue === SELLER_CONTENT_CLEAR || formValue === "" ? null : formValue;
  if (next !== null && !supported.includes(next)) {
    return { changed: false, next: null, error: "UNSUPPORTED_VALUE" };
  }

  return { changed: next !== baseline, next, error: null };
}

// ---------------------------------------------------------------------------
// Body type vs. category
// ---------------------------------------------------------------------------

export type SellerContentBodyTypeReviewReason =
  | "category-changed-unavailable"
  | "category-changed-unverified";

/**
 * Catalogue evidence about the body types the selected category offers.
 *
 * `bodyTypeIds` is `undefined` while the list is unknown (loading, or the
 * request failed). An unknown list is never read as "the category has no body
 * types": both cases block the write, but they explain themselves differently.
 */
export interface SellerContentBodyTypeContext {
  bodyTypeIds?: readonly string[];
}

export interface SellerContentBodyTypeReview {
  /** `true` while the category change may not be submitted yet. */
  required: boolean;
  reason: SellerContentBodyTypeReviewReason | null;
  categoryChanged: boolean;
  /** The selected body type, or `null` when there is none to review. */
  bodyTypeId: string | null;
  message: string | null;
}

/** The body type the form currently carries; sentinels are not values. */
function selectedBodyTypeId(values: SellerContentFormValues): string | null {
  const value = values.bodyTypeId;
  if (
    value === "" ||
    value === SELLER_CONTENT_CLEAR ||
    value === SELLER_CONTENT_KEEP
  ) {
    return null;
  }
  return value;
}

/**
 * Decides whether a pending category change needs an explicit body-type decision.
 *
 * The backend rejects `bodyTypeId` unless the body type exists, is active (or is
 * the value the listing already stores) and belongs to the submitted category
 * (`assertListingTaxonomy`: `BODY_TYPE_CATEGORY_MISMATCH`). So a category change
 * with a body type the new category does not offer cannot be submitted, and it
 * is never resolved by quietly dropping the value: the stored id is shown, the
 * conflict is explained, and the seller picks a valid replacement or clears it.
 *
 * Validity is taken from catalogue **ids** for the selected category, never from
 * names or label matching. A still-valid body type (one the new category also
 * offers) stays untouched and is omitted from the payload entirely.
 */
export function describeSellerContentBodyTypeReview(
  baseline: SellerListing,
  values: SellerContentFormValues,
  context: SellerContentBodyTypeContext = {},
): SellerContentBodyTypeReview {
  const categoryChanged = values.categoryId !== textOrEmpty(baseline.categoryId);
  const bodyTypeId = selectedBodyTypeId(values);
  const typeLocked = typeof baseline.typeId === "string" && baseline.typeId !== "";

  const settled: SellerContentBodyTypeReview = {
    required: false,
    reason: null,
    categoryChanged,
    bodyTypeId,
    message: null,
  };

  // Nothing to resolve: the category is unchanged, cannot change, or the
  // seller already cleared the body type explicitly.
  if (!categoryChanged || typeLocked || bodyTypeId === null) return settled;

  if (context.bodyTypeIds === undefined) {
    return {
      required: true,
      reason: "category-changed-unverified",
      categoryChanged,
      bodyTypeId,
      message:
        "فهرست نوع بدنه برای دسته‌بندی جدید در دسترس نیست؛ برای جلوگیری از حذف ناخواسته، تغییر دسته‌بندی ارسال نمی‌شود. تا زمانی که این فهرست بارگذاری نشود، یک نوع بدنه معتبر انتخاب کنید یا نوع بدنه را صریحاً حذف کنید.",
    };
  }

  if (context.bodyTypeIds.includes(bodyTypeId)) return settled;

  return {
    required: true,
    reason: "category-changed-unavailable",
    categoryChanged,
    bodyTypeId,
    message:
      "نوع بدنه فعلی در دسته‌بندی جدید موجود نیست. مقدار فعلی به‌صورت خودکار حذف نمی‌شود؛ برای ادامه یک نوع بدنه معتبر انتخاب کنید یا آن را صریحاً حذف کنید.",
  };
}

function requiredId(
  value: string,
  baseline: string | null,
): { changed: boolean; next: string | null; error: SellerContentFieldErrorCode | null } {
  if (value === baseline) return { changed: false, next: null, error: null };
  if (value === "" || value === SELLER_CONTENT_CLEAR) {
    return { changed: false, next: null, error: "REQUIRED" };
  }
  if (!looksLikeUuid(value)) return { changed: false, next: null, error: "INVALID_UUID" };
  return { changed: true, next: value, error: null };
}

/**
 * Builds the exact `PATCH /seller/listings/:id/content` body.
 *
 * Only fields whose value differs from the fetched baseline are emitted, so an
 * untouched optional field is never rewritten. `attributes`, `cityId`,
 * `freeZoneId`, `slug`, `status`, price and mileage are structurally
 * unreachable here: the payload object only ever receives the eleven content
 * keys below.
 */
export function buildSellerContentPatch(
  baseline: SellerListing,
  values: SellerContentFormValues,
  context: SellerContentBodyTypeContext = {},
): SellerContentPatchResult {
  const payload: UpdateSellerListingContentInput = {};
  const changed: SellerContentField[] = [];
  const errors: SellerContentFieldError[] = [];

  const push = (field: SellerContentField, value: string | number | null) => {
    (payload as Record<string, unknown>)[field] = value;
    changed.push(field);
  };

  // title -------------------------------------------------------------------
  const baselineTitle = textOrEmpty(baseline.title);
  if (values.title !== baselineTitle) {
    if (values.title.trim() === "") {
      errors.push({ field: "title", code: "REQUIRED" });
    } else if (countSellerContentCodePoints(values.title) > SELLER_CONTENT_TITLE_MAX_CODE_POINTS) {
      errors.push({ field: "title", code: "TOO_LONG" });
    } else {
      push("title", values.title);
    }
  }

  // description -------------------------------------------------------------
  const baselineDescription = textOrEmpty(baseline.description);
  if (values.description !== baselineDescription) {
    if (values.description.trim() === "") {
      errors.push({ field: "description", code: "REQUIRED" });
    } else if (
      countSellerContentCodePoints(values.description) >
      SELLER_CONTENT_DESCRIPTION_MAX_CODE_POINTS
    ) {
      errors.push({ field: "description", code: "TOO_LONG" });
    } else {
      push("description", values.description);
    }
  }

  // condition — required, never cleared --------------------------------------
  const baselineCondition = textOrEmpty(baseline.condition);
  if (values.condition !== SELLER_CONTENT_KEEP && values.condition !== baselineCondition) {
    if (values.condition === "" || values.condition === SELLER_CONTENT_CLEAR) {
      errors.push({ field: "condition", code: "REQUIRED" });
    } else if (!(SELLER_CONTENT_SUPPORTED_CONDITIONS as readonly string[]).includes(values.condition)) {
      errors.push({ field: "condition", code: "UNSUPPORTED_VALUE" });
    } else {
      push("condition", values.condition);
    }
  }

  // year --------------------------------------------------------------------
  const baselineYear =
    typeof baseline.year === "number" && Number.isFinite(baseline.year) ? baseline.year : null;
  const yearText = normalizeDigits(values.year).trim();
  if (yearText !== (baselineYear === null ? "" : String(baselineYear))) {
    if (yearText === "") {
      errors.push({ field: "year", code: "REQUIRED" });
    } else if (!/^\d+$/.test(yearText)) {
      errors.push({ field: "year", code: "INVALID_NUMBER" });
    } else {
      const year = Number(yearText);
      if (
        !Number.isSafeInteger(year) ||
        year < SELLER_CONTENT_MIN_YEAR ||
        year > SELLER_CONTENT_MAX_YEAR
      ) {
        errors.push({ field: "year", code: "OUT_OF_RANGE" });
      } else if (year !== baselineYear) {
        push("year", year);
      }
    }
  }

  // transmission ------------------------------------------------------------
  const transmission = resolveNullable(
    values.transmission,
    typeof baseline.transmission === "string" ? baseline.transmission : null,
    SELLER_CONTENT_SUPPORTED_TRANSMISSIONS,
  );
  if (transmission.error) errors.push({ field: "transmission", code: transmission.error });
  else if (transmission.changed) push("transmission", transmission.next);

  // fuelType ----------------------------------------------------------------
  const fuelType = resolveNullable(
    values.fuelType,
    typeof baseline.fuelType === "string" ? baseline.fuelType : null,
    SELLER_CONTENT_SUPPORTED_FUEL_TYPES,
  );
  if (fuelType.error) errors.push({ field: "fuelType", code: fuelType.error });
  else if (fuelType.changed) push("fuelType", fuelType.next);

  // color — a plain string, never a palette index ----------------------------
  const baselineColor =
    typeof baseline.color === "string" && baseline.color.trim() !== "" ? baseline.color : null;
  const colorNext = values.color.trim() === "" ? null : values.color;
  if (colorNext !== baselineColor) {
    if (colorNext !== null && countSellerContentCodePoints(colorNext) > SELLER_CONTENT_COLOR_MAX_CODE_POINTS) {
      errors.push({ field: "color", code: "TOO_LONG" });
    } else {
      push("color", colorNext);
    }
  }

  // categoryId / makeId / modelId -------------------------------------------
  const category = requiredId(values.categoryId, textOrEmpty(baseline.categoryId) || null);
  const make = requiredId(values.makeId, textOrEmpty(baseline.makeId) || null);
  const model = requiredId(values.modelId, textOrEmpty(baseline.modelId) || null);

  if (category.error) errors.push({ field: "categoryId", code: category.error });
  if (make.error) errors.push({ field: "makeId", code: make.error });
  if (model.error) errors.push({ field: "modelId", code: model.error });

  const typeLocked = typeof baseline.typeId === "string" && baseline.typeId !== "";

  if (category.changed && !category.error) {
    if (typeLocked) {
      // Never discard the stored type, and never send a type that belongs to
      // the old category: the change is refused instead.
      errors.push({ field: "categoryId", code: "TYPE_LOCKED" });
    } else {
      push("categoryId", category.next);
    }
  }

  if (make.changed && !make.error) push("makeId", make.next);

  if (make.changed && !make.error) {
    // A new make invalidates the stored model (MODEL_MAKE_MISMATCH), so the
    // model must be chosen again explicitly instead of being carried over.
    if (!model.changed || model.error) {
      if (!model.error) errors.push({ field: "modelId", code: "REQUIRED" });
    } else {
      push("modelId", model.next);
    }
  } else if (model.changed && !model.error) {
    push("modelId", model.next);
  }

  // bodyTypeId — a nullable id that is only ever cleared on purpose:
  // `KEEP` preserves the stored value by omission (an id the catalogue does not
  // offer), `CLEAR`/an empty control is the seller's explicit removal, and a
  // selection the new category does not offer is refused instead of dropped.
  const baselineBodyType = bodyTypeBaseline(baseline);
  const selectedBodyType = values.bodyTypeId;
  const bodyTypeNext =
    selectedBodyType === SELLER_CONTENT_KEEP
      ? undefined
      : selectedBodyType === SELLER_CONTENT_CLEAR || selectedBodyType === ""
        ? null
        : selectedBodyType;

  if (bodyTypeNext !== undefined) {
    const bodyTypeReview = describeSellerContentBodyTypeReview(baseline, values, context);

    if (bodyTypeNext !== null && !looksLikeUuid(bodyTypeNext)) {
      errors.push({ field: "bodyTypeId", code: "INVALID_UUID" });
    } else if (bodyTypeReview.required && !category.error) {
      // A category the seller did not actually provide is already refused above;
      // reviewing the body type against it would only add a second, misleading
      // complaint about the same incomplete change.
      errors.push({
        field: "bodyTypeId",
        code:
          bodyTypeReview.reason === "category-changed-unavailable"
            ? "BODY_TYPE_CATEGORY_MISMATCH"
            : "BODY_TYPE_UNVERIFIED",
      });
    } else if (bodyTypeNext !== baselineBodyType) {
      push("bodyTypeId", bodyTypeNext);
    }
  }

  if (errors.length > 0) return { ok: false, reason: "invalid", errors };
  if (changed.length === 0) return { ok: false, reason: "no-changes" };

  return { ok: true, payload, changed };
}

function bodyTypeBaseline(baseline: SellerListing): string | null {
  return typeof baseline.bodyTypeId === "string" && baseline.bodyTypeId !== ""
    ? baseline.bodyTypeId
    : null;
}

// ---------------------------------------------------------------------------
// Ambiguous outcomes
// ---------------------------------------------------------------------------

export type SellerContentReconcileState =
  | "applied"
  | "not-applied"
  | "conflict"
  | "unverified";

export type SellerContentReconcileOutcome =
  | { state: "applied"; dto: SellerListing }
  | { state: "not-applied"; dto: SellerListing }
  | { state: "conflict"; dto: SellerListing }
  | { state: "unverified" };

/**
 * Fields whose drift makes a prepared edit unsafe to send.
 *
 * Content only: a commercial change by another tab must not block a content
 * save, but changed content means this form's baseline is stale.
 */
export const SELLER_CONTENT_BASELINE_FIELDS: readonly string[] = [
  "title",
  "description",
  "condition",
  "year",
  "transmission",
  "fuelType",
  "color",
  "categoryId",
  "typeId",
  "makeId",
  "modelId",
  "bodyTypeId",
];

/**
 * Whether the freshly read listing still carries the values this edit was
 * prepared against. The server has no concurrency token, so this comparison is
 * what prevents a stale form from silently replacing newer content.
 */
export function sellerContentBaselineMatches(
  current: SellerListing,
  baseline: SellerListing,
): boolean {
  return SELLER_CONTENT_BASELINE_FIELDS.every((field) => {
    const key = field as keyof SellerListing;
    return (current[key] ?? null) === (baseline[key] ?? null);
  });
}

/** `null` and a missing value mean the same thing on the wire. */
function contentValueMatches(dto: SellerListing, key: string, expected: unknown): boolean {
  const actual = (dto as unknown as Record<string, unknown>)[key];
  if (expected === null) return actual === null || actual === undefined;
  return actual === expected;
}

export function countMatchingContentFields(
  dto: SellerListing,
  payload: UpdateSellerListingContentInput,
): { matched: number; total: number } {
  const keys = Object.keys(payload);
  const matched = keys.filter((key) =>
    contentValueMatches(dto, key, (payload as Record<string, unknown>)[key]),
  ).length;
  return { matched, total: keys.length };
}

/**
 * Resolves an ambiguous PATCH by reading the listing again.
 *
 * - every intended value is present → the write landed;
 * - none is → the write did not land (an explicit retry is safe);
 * - some are → the listing changed unexpectedly, so it is a conflict and no
 *   automatic second PATCH is issued;
 * - the re-read itself fails or is for another listing → unverified, which also
 *   never leads to another PATCH.
 */
export async function reconcileSellerContentUpdate(input: {
  listingId: string;
  payload: UpdateSellerListingContentInput;
  fetchDetail?: (listingId: string) => Promise<SellerListing>;
}): Promise<SellerContentReconcileOutcome> {
  const fetchDetail = input.fetchDetail ?? fetchSellerListing;

  let dto: SellerListing;
  try {
    dto = await fetchDetail(input.listingId);
  } catch {
    return { state: "unverified" };
  }

  if (!isSellerListingDetailPayload(dto, input.listingId)) return { state: "unverified" };

  const { matched, total } = countMatchingContentFields(dto, input.payload);
  if (total === 0) return { state: "not-applied", dto };
  if (matched === total) return { state: "applied", dto };
  if (matched === 0) return { state: "not-applied", dto };
  return { state: "conflict", dto };
}

// ---------------------------------------------------------------------------
// Submit failures
// ---------------------------------------------------------------------------

export type SellerContentSubmitAction = "form" | "reload" | "reconcile" | "retry" | "none";

export interface SellerContentSubmitError {
  kind: SellerListingsErrorKind | "conflict" | "ambiguous";
  message: string;
  /** The form field the backend blamed, when it named one. */
  field: SellerContentField | null;
  /** What the UI may offer: fix the form, reload, or verify on the server. */
  action: SellerContentSubmitAction;
}

function blamedField(error: unknown): SellerContentField | null {
  if (!(error instanceof ApiError)) return null;
  const field = typeof error.field === "string" ? error.field : null;
  if (!field) return null;
  return (SELLER_CONTENT_FIELDS as readonly string[]).includes(field)
    ? (field as SellerContentField)
    : null;
}

/**
 * Classifies a failed content PATCH.
 *
 * A 409 is the server's "this state does not allow content edits": the page
 * must be reloaded, never overwritten. Transport failures are ambiguous, so the
 * caller reconciles before it reports success or offers a retry.
 */
export function describeSellerContentSubmitError(error: unknown): SellerContentSubmitError {
  if (error instanceof ApiError && error.status === 409) {
    return {
      kind: "conflict",
      message:
        "این آگهی در وضعیت فعلی قابل ویرایش نیست (ممکن است وضعیت آن تغییر کرده باشد). صفحه آگهی را دوباره بارگذاری کنید.",
      field: null,
      action: "reload",
    };
  }

  const kind = classifySellerApiError(error);

  switch (kind) {
    case "unauthenticated":
      return {
        kind,
        message: "نشست شما معتبر نیست. برای ذخیره تغییرات دوباره وارد حساب خود شوید.",
        field: null,
        action: "none",
      };
    case "forbidden":
      return {
        kind,
        message: "این حساب اجازه ویرایش این آگهی را ندارد.",
        field: null,
        action: "none",
      };
    case "not-found":
      return {
        kind,
        message: "این آگهی پیدا نشد. صفحه آگهی‌های سرور را دوباره بارگذاری کنید.",
        field: null,
        action: "reload",
      };
    case "validation":
      return {
        kind,
        message: "برخی مقادیر پذیرفته نشد. موارد مشخص‌شده را اصلاح کنید.",
        field: blamedField(error),
        action: "form",
      };
    case "invalid-state":
    case "slug-conflict":
      return {
        kind: "conflict",
        message:
          "این آگهی در وضعیت فعلی قابل ویرایش نیست (ممکن است وضعیت آن تغییر کرده باشد). صفحه آگهی را دوباره بارگذاری کنید.",
        field: null,
        action: "reload",
      };
    case "network":
    case "server":
    default:
      return {
        kind: "ambiguous",
        message:
          "پاسخ سرور دریافت نشد و نتیجه ذخیره مشخص نیست. وضعیت آگهی از سرور بررسی می‌شود؛ تغییرات دوباره به‌صورت خودکار ارسال نمی‌شوند.",
        field: null,
        action: "reconcile",
      };
  }
}

/** The Persian result banner, derived from the status before and after. */
export function sellerContentSavedMessage(
  statusBefore: string | null,
  statusAfter: string | null,
): string {
  if (statusBefore === "PUBLISHED" && statusAfter === "PENDING_REVIEW") {
    return "تغییرات ذخیره شد. آگهی از «منتشرشده» به «در انتظار بررسی» منتقل شد و تا تأیید دوباره در صفحه عمومی نمایش داده نمی‌شود.";
  }
  if (statusAfter === "PENDING_REVIEW") {
    return "تغییرات ذخیره شد و آگهی در انتظار بررسی است.";
  }
  // Editing a rejected listing never resubmits it, so the banner must not imply
  // that the rejection was resolved.
  if (statusAfter === "REJECTED") {
    return "تغییرات ذخیره شد، اما آگهی همچنان «ردشده» است و دلیل رد شدن پاک نشده است. برای بررسی دوباره، از دکمه «ارسال دوباره برای بررسی» در همین صفحه استفاده کنید.";
  }
  return "تغییرات با موفقیت ذخیره شد.";
}
