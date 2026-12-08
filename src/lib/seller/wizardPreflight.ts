/**
 * P4-06.6 — seller preflight for the New Listing Wizard.
 *
 * This module is the only bridge between the wizard's form state and the pure
 * mapper from P4-06.5. It is still pure: no React, no storage, no network. The
 * wizard hands in its current values plus the UUIDs it already resolved from the
 * loaded catalogs, and receives field-level, machine-coded errors to display.
 *
 * Nothing here submits, uploads or generates a slug. The slug is either supplied
 * by the caller or reported as a blocker: without one the result is explicitly
 * `FIELDS_VALID`, never `READY_FOR_DRAFT`, so the UI cannot claim the listing is
 * ready for server draft creation.
 */
import {
  LISTING_MAX_YEAR,
  LISTING_MIN_YEAR,
  mapSellerListingForm,
  type SellerListingField,
  type SellerListingMappingError,
  type SellerListingMappingErrorCode,
} from "./listingMapper";

/** Mirrors the backend DTO/service limits (`listing.service.ts`, `seller-listing-request.dto.ts`). */
export const LISTING_TITLE_MAX_CODE_POINTS = 140;
export const LISTING_DESCRIPTION_MAX_CODE_POINTS = 5000;
export const LISTING_COLOR_MAX_CODE_POINTS = 40;

/** The only condition values the backend enum accepts. */
export type ListingConditionValue = "NEW" | "USED";

/** Persian labels for the UI; the stored value always stays the backend enum. */
export const CONDITION_OPTIONS: ReadonlyArray<{
  value: ListingConditionValue;
  label: string;
}> = Object.freeze([
  { value: "NEW", label: "صفر (نو)" },
  { value: "USED", label: "کارکرده" },
]);

/** Persian field labels used in preflight messages. */
export const SELLER_FIELD_LABELS: Readonly<Record<SellerListingField, string>> = Object.freeze({
  slug: "نشانی آگهی",
  title: "عنوان آگهی",
  description: "توضیحات آگهی",
  condition: "وضعیت خودرو",
  year: "سال ساخت",
  categoryId: "دسته‌بندی",
  makeId: "برند",
  modelId: "مدل",
  bodyType: "نوع بدنه",
  cityId: "شهر",
  km: "کارکرد",
  gear: "گیربکس",
  fuel: "نوع سوخت",
  color: "رنگ بدنه",
  price: "قیمت",
});

/**
 * Counts Unicode code points, not UTF-16 code units.
 *
 * `"🚗".length` is 2 but the backend counts one character, so Persian text and
 * emoji must be measured with the same rule the server uses.
 */
export function codePointLength(value: string | null | undefined): number {
  if (!value) return 0;
  return Array.from(value).length;
}

/** Reads a condition stored on an existing local listing; anything else is "unset". */
export function readStoredCondition(value: unknown): ListingConditionValue | "" {
  return value === "NEW" || value === "USED" ? value : "";
}

/** The value to persist on a local listing; `undefined` keeps old records unchanged. */
export function conditionForStorage(value: unknown): ListingConditionValue | undefined {
  const condition = readStoredCondition(value);
  return condition === "" ? undefined : condition;
}

export interface SellerPreflightForm {
  title: string;
  description: string;
  condition: string;
  year: string;
  km: string;
  gear: string;
  fuel: string;
  color: string;
  priceInput: string;
  priceCurrency: string;
}

export interface SellerPreflightResolvedIds {
  categoryId?: string | null;
  makeId?: string | null;
  modelId?: string | null;
  /** Wizard body-type id (`suv`, `pickup`, …). */
  bodyType?: string | null;
  /** Catalog UUID resolved for `bodyType`. */
  bodyTypeId?: string | null;
  cityId?: string | null;
}

/** One field-level problem, carrying the mapper's machine-readable code. */
export interface SellerPreflightError {
  field: SellerListingField;
  code: SellerListingMappingErrorCode;
  /** Persian text for display; the code above stays the source of truth. */
  message: string;
}

export interface SellerPreflightResult {
  /** True when every field inspected here passes; independent of `readiness`. */
  ok: boolean;
  /**
   * - `INVALID`: a field the seller can fix is wrong.
   * - `FIELDS_VALID`: every inspected field passes, but a server-side
   *   prerequisite is still missing (see `blockers`).
   * - `READY_FOR_DRAFT`: fields pass and a valid slug was supplied, so the draft
   *   can be created without re-checking anything.
   */
  readiness: SellerPreflightReadiness;
  errors: SellerPreflightError[];
  /** Server-side requirements this phase cannot satisfy on the seller's behalf. */
  blockers: SellerPreflightBlocker[];
}

/**
 * How far the listing has got towards a server draft.
 *
 * `READY_FOR_DRAFT` is the only state that means "nothing is missing"; P4-06.7
 * can branch on it instead of re-deriving requirements.
 */
export type SellerPreflightReadiness = "INVALID" | "FIELDS_VALID" | "READY_FOR_DRAFT";

/** A requirement the caller must still supply; today only the generated slug. */
export type SellerPreflightBlocker = "slug";

export interface SellerPreflightOptions {
  /**
   * Slug the caller already generated. Never derived here: omitting it keeps
   * `readiness` at `FIELDS_VALID` rather than implying the draft is creatable.
   */
  slug?: string | null;
}

function normalizeDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

function describe(error: SellerListingMappingError): string {
  const label = SELLER_FIELD_LABELS[error.field];

  switch (error.code) {
    case "REQUIRED":
      return `${label} الزامی است.`;
    case "INVALID_UUID":
      return `${label} در کاتالوگ سرور پیدا نشد؛ دوباره انتخاب کنید.`;
    case "INVALID_NUMBER":
      return `${label} باید عدد صحیح و بدون جداکننده باشد.`;
    case "OUT_OF_RANGE": {
      if (error.field === "title") {
        return `عنوان آگهی حداکثر ${LISTING_TITLE_MAX_CODE_POINTS} کاراکتر است.`;
      }
      if (error.field === "description") {
        return `توضیحات آگهی حداکثر ${LISTING_DESCRIPTION_MAX_CODE_POINTS} کاراکتر است.`;
      }
      if (error.field === "color") {
        return `رنگ بدنه حداکثر ${LISTING_COLOR_MAX_CODE_POINTS} کاراکتر است.`;
      }
      if (error.field === "year") {
        return `سال ساخت باید بین ${LISTING_MIN_YEAR} و ${LISTING_MAX_YEAR} باشد.`;
      }
      return `${label} خارج از محدوده مجاز است.`;
    }
    case "UNSUPPORTED_VALUE":
    default: {
      if (error.field === "gear") return "این نوع گیربکس در سرور پشتیبانی نمی‌شود.";
      if (error.field === "fuel") return "این نوع سوخت در سرور پشتیبانی نمی‌شود.";
      if (error.field === "bodyType") return "این نوع بدنه در سرور پشتیبانی نمی‌شود.";
      if (error.field === "condition") return "وضعیت خودرو باید نو یا کارکرده باشد.";
      if (error.field === "price") return "این مقدار قیمت در سرور پشتیبانی نمی‌شود.";
      return `${label} در سرور پشتیبانی نمی‌شود.`;
    }
  }
}

function yearError(value: string): SellerListingMappingErrorCode | null {
  const normalized = normalizeDigits(value ?? "").trim();
  if (normalized === "") return "REQUIRED";
  if (!/^\d+$/.test(normalized)) return "INVALID_NUMBER";
  const year = Number(normalized);
  if (!Number.isSafeInteger(year)) return "INVALID_NUMBER";
  if (year < LISTING_MIN_YEAR || year > LISTING_MAX_YEAR) return "OUT_OF_RANGE";
  return null;
}

/**
 * Validates the wizard form against the seller API contract.
 *
 * All problems are collected and de-duplicated; the form is never mutated.
 * Unsupported values (CVT, dual-clutch, plug-in hybrid, pickup/van, …) keep the
 * mapper's `UNSUPPORTED_VALUE` error and are never swapped for another enum.
 */
export function preflightSellerListing(
  form: SellerPreflightForm,
  resolved: SellerPreflightResolvedIds = {},
  options: SellerPreflightOptions = {},
): SellerPreflightResult {
  const errors: SellerListingMappingError[] = [];

  const title = form.title ?? "";
  if (title.trim() === "") {
    errors.push({ field: "title", code: "REQUIRED", value: title });
  } else if (codePointLength(title) > LISTING_TITLE_MAX_CODE_POINTS) {
    errors.push({ field: "title", code: "OUT_OF_RANGE", value: title });
  }

  const description = form.description ?? "";
  if (description.trim() === "") {
    errors.push({ field: "description", code: "REQUIRED", value: description });
  } else if (codePointLength(description) > LISTING_DESCRIPTION_MAX_CODE_POINTS) {
    errors.push({ field: "description", code: "OUT_OF_RANGE", value: description });
  }

  // Only emptiness is decided here; any other value is judged by the mapper so
  // an out-of-enum condition keeps its `UNSUPPORTED_VALUE` code.
  if ((form.condition ?? "").trim() === "") {
    errors.push({ field: "condition", code: "REQUIRED", value: form.condition ?? "" });
  }

  const yearCode = yearError(form.year);
  if (yearCode) {
    errors.push({ field: "year", code: yearCode, value: form.year ?? "" });
  }

  const color = form.color ?? "";
  if (codePointLength(color) > LISTING_COLOR_MAX_CODE_POINTS) {
    errors.push({ field: "color", code: "OUT_OF_RANGE", value: color });
  }

  const mapped = mapSellerListingForm({
    // Slug generation is deliberately out of scope; the caller supplies one.
    slug: options.slug ?? "",
    title,
    description,
    condition: form.condition,
    year: form.year,
    categoryId: resolved.categoryId ?? null,
    makeId: resolved.makeId ?? null,
    modelId: resolved.modelId ?? null,
    bodyType: resolved.bodyType ?? null,
    bodyTypeId: resolved.bodyTypeId ?? null,
    cityId: resolved.cityId ?? null,
    km: form.km,
    gear: form.gear,
    fuel: form.fuel,
    color: form.color,
    priceInput: form.priceInput,
    priceCurrency: form.priceCurrency,
  });

  const blockers = new Set<SellerPreflightBlocker>();

  if (!mapped.ok) {
    for (const error of mapped.errors) {
      if (error.field === "slug") {
        // The seller cannot act on a missing slug, so it is a blocker for the
        // next phase instead of a field error shown in the wizard.
        blockers.add("slug");
        continue;
      }
      errors.push(error);
    }
  }

  const seen = new Set<string>();
  const result: SellerPreflightError[] = [];
  for (const error of errors) {
    const key = `${error.field}:${error.code}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ field: error.field, code: error.code, message: describe(error) });
  }

  const readiness: SellerPreflightReadiness =
    result.length > 0 ? "INVALID" : blockers.size > 0 ? "FIELDS_VALID" : "READY_FOR_DRAFT";

  return { ok: result.length === 0, readiness, errors: result, blockers: [...blockers] };
}
