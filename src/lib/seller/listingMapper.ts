/**
 * Pure mapping and validation from the New Listing Wizard form to the seller
 * listing API (P4-06.5).
 *
 * This module owns no state and performs no I/O: it never reads the taxonomy or
 * location catalogs, never generates a slug, and never calls the API. The caller
 * hands in backend UUIDs that it already resolved from the loaded catalogs, and
 * receives either a ready `POST /seller/listings` body (plus, for one
 * unrepresentable state, a commercial PATCH to send after creation) or a list
 * of field-level errors.
 *
 * The contract is the backend DTO in
 * `apps/api/src/marketplace/http/dto/seller-listing-request.dto.ts`:
 *
 * - only fields that exist on the create DTO are ever emitted (`typeId` and
 *   `freeZoneId` are deliberately absent);
 * - money is an exact atomic-unit decimal string, never a number;
 * - a value without an explicit, verified backend equivalent is reported as a
 *   field error instead of being substituted (no guessed CVT/dual-clutch or
 *   plug-in-hybrid equivalences);
 * - invalid user input is a return value, not a thrown exception.
 */
import type {
  CreateSellerListingDraftInput,
  SellerListingCondition,
  SellerListingCurrency,
  SellerListingFuelType,
  SellerListingPriceInput,
  SellerListingTransmission,
  UpdateSellerListingCommercialInput,
} from "../api/sellerListings";
import { looksLikeUuid } from "../catalogMapping";

// ---------------------------------------------------------------------------
// Backend limits (mirrored from listing.constants.ts / seller-listing DTO)
// ---------------------------------------------------------------------------

export const LISTING_MIN_YEAR = 1300;
export const LISTING_MAX_YEAR = 2100;
/** `Listing.slug` is `VARCHAR(180)`; the DTO also enforces this length. */
const SLUG_MAX_LENGTH = 180;
/** `Listing.color` is `VARCHAR(40)`. */
const COLOR_MAX_LENGTH = 40;
/** `mileageKm` is an `int4`. */
const INT4_MAX = 2_147_483_647;
/** Documented price ceiling: 10^15 atomic units (`BigInt(...)` keeps TS < ES2020 happy). */
const MAX_ATOMIC_UNITS: bigint = BigInt("1000000000000000");
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

/**
 * The wizard fields the mapper consumes.
 *
 * Names follow `NewListingWizard`'s form state on purpose. Everything is a plain
 * value: no catalog resources, no selection objects and no stores are accepted.
 */
export interface SellerListingFormInput {
  /** Unique public identifier, supplied by the caller; this module never builds one. */
  slug: string;
  title: string;
  /** The seller's own text. Never composed here, and empty text is rejected. */
  description: string;
  /** Must be supplied explicitly; the wizard has no condition field of its own. */
  condition?: string | null;
  /** Approved Gregorian model year, as typed/selected (Persian digits allowed). */
  year?: string | number | null;
  categoryId?: string | null;
  makeId?: string | null;
  modelId?: string | null;
  /** Wizard body-type id (`suv`, `sedan`, …), not a UUID. */
  bodyType?: string | null;
  /** Backend UUID the caller resolved for {@link bodyType}; `mpv` etc. included. */
  bodyTypeId?: string | null;
  /** Backend city UUID the caller resolved from the selected city. */
  cityId?: string | null;
  /** Odometer reading in kilometres, as typed. */
  km?: string | number | null;
  /** Wizard gearbox value (`اتوماتیک`, `دستی`, `CVT`, …). */
  gear?: string | null;
  /** Wizard fuel value (`بنزین`, `هیبرید`, …). */
  fuel?: string | null;
  /** Free-text body colour; the backend stores a plain string. */
  color?: string | null;
  /** Human-facing price as typed, in `priceCurrency` units. */
  priceInput?: string | null;
  /** Wizard currency, including the `negotiable` marketplace state. */
  priceCurrency?: string | null;
}

// ---------------------------------------------------------------------------
// Result
// ---------------------------------------------------------------------------

export type SellerListingField =
  | "slug"
  | "title"
  | "description"
  | "condition"
  | "year"
  | "categoryId"
  | "makeId"
  | "modelId"
  | "bodyType"
  | "cityId"
  | "km"
  | "gear"
  | "fuel"
  | "color"
  | "price";

export type SellerListingMappingErrorCode =
  | "REQUIRED"
  | "INVALID_UUID"
  | "UNSUPPORTED_VALUE"
  | "INVALID_NUMBER"
  | "OUT_OF_RANGE";

export interface SellerListingMappingError {
  field: SellerListingField;
  code: SellerListingMappingErrorCode;
  /** The offending input value exactly as supplied (empty string when missing). */
  value: string;
}

export interface SellerListingMappingSuccess {
  ok: true;
  input: CreateSellerListingDraftInput;
  /**
   * Commercial changes the create endpoint cannot express, to be sent as
   * `PATCH /seller/listings/:id/commercial` after creation (never sent here).
   *
   * The only such state today is a negotiable-only listing: `POST` requires a
   * price pair whenever `price` is present, so "negotiable, no amount" is
   * created without a price and flagged by this patch.
   */
  commercialPatch: UpdateSellerListingCommercialInput | null;
}

export interface SellerListingMappingFailure {
  ok: false;
  errors: SellerListingMappingError[];
}

export type SellerListingMappingResult =
  | SellerListingMappingSuccess
  | SellerListingMappingFailure;

// ---------------------------------------------------------------------------
// Verified enum tables
// ---------------------------------------------------------------------------

/**
 * Wizard body-type id → backend `VehicleBodyType.slug`.
 *
 * Only the eight approved catalog body types are accepted. `pickup`, `van` and
 * `other` have no approved backend row, so they are rejected rather than
 * replaced by a nearby type.
 */
export const BODY_TYPE_MAP: Readonly<Record<string, string>> = Object.freeze({
  sedan: "sedan",
  hatchback: "hatchback",
  suv: "suv",
  crossover: "crossover",
  coupe: "coupe",
  convertible: "convertible",
  wagon: "wagon",
  mpv: "mpv",
});

/**
 * Wizard gearbox text → backend `Transmission`.
 *
 * CVT and dual-clutch are deliberately absent: no product decision authorizes
 * treating them as `AUTOMATIC`.
 */
const GEAR_MAP: Readonly<Record<string, SellerListingTransmission>> = Object.freeze({
  "اتوماتیک": "AUTOMATIC",
  "دستی": "MANUAL",
});

/**
 * Wizard fuel text → backend `FuelType`.
 *
 * Plug-in hybrids and free-text fuels are absent: the backend has no `PHEV`
 * value, and silently filing them as `HYBRID` would be lossy.
 */
const FUEL_MAP: Readonly<Record<string, SellerListingFuelType>> = Object.freeze({
  "بنزین": "PETROL",
  "دیزل": "DIESEL",
  "هیبرید": "HYBRID",
  "برقی": "ELECTRIC",
});

/** Wizard currency key → backend `Currency`. `negotiable` is not a currency. */
const CURRENCY_MAP: Readonly<Record<string, SellerListingCurrency>> = Object.freeze({
  toman: "TOMAN",
  irr: "IRR",
  usd: "USD",
  aed: "AED",
});

/** Atomic-unit decimal places, per `money.ts` (`CURRENCY_EXPONENT`). */
const CURRENCY_EXPONENT: Readonly<Record<SellerListingCurrency, number>> = Object.freeze({
  IRR: 0,
  TOMAN: 0,
  USD: 2,
  AED: 2,
});

const NEGOTIABLE_CURRENCY = "negotiable";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Rewrites Persian and Arabic-Indic digits to ASCII.
 *
 * This is digit transliteration only: it changes no value and performs no
 * calendar conversion (a Gregorian `2022` stays `2022`, and a supplied `1402`
 * stays `1402`).
 */
function normalizeDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

function text(value: string | null | undefined): string {
  return value == null ? "" : value.trim();
}

function raw(value: unknown): string {
  return value == null ? "" : String(value);
}

function failure(field: SellerListingField, code: SellerListingMappingErrorCode, value: unknown) {
  return { field, code, value: raw(value) } satisfies SellerListingMappingError;
}

/**
 * Converts a typed decimal amount to an exact atomic-unit decimal string.
 *
 * Only string/BigInt arithmetic is used. Separators, signs, exponent notation,
 * leading zeros and more fractional digits than the currency supports are
 * rejected instead of being cleaned up.
 */
function parseAtomicAmount(
  input: string,
  exponent: number,
): { ok: true; amount: string } | { ok: false; code: SellerListingMappingErrorCode } {
  const value = normalizeDigits(input).trim();

  if (value === "") return { ok: false, code: "REQUIRED" };
  if (value.startsWith("-")) return { ok: false, code: "INVALID_NUMBER" };

  let whole: string;
  let fraction = "";

  if (exponent === 0) {
    if (!/^(0|[1-9]\d*)$/.test(value)) return { ok: false, code: "INVALID_NUMBER" };
    whole = value;
  } else {
    const match = /^(0|[1-9]\d*)(?:\.(\d+))?$/.exec(value);
    if (!match) return { ok: false, code: "INVALID_NUMBER" };
    whole = match[1] as string;
    fraction = match[2] ?? "";
    if (fraction.length > exponent) return { ok: false, code: "INVALID_NUMBER" };
  }

  const atomic = BigInt(`${whole}${fraction.padEnd(exponent, "0")}`);
  if (atomic > MAX_ATOMIC_UNITS) return { ok: false, code: "OUT_OF_RANGE" };

  return { ok: true, amount: atomic.toString() };
}

function parseYear(
  value: string | number | null | undefined,
): { ok: true; year: number } | { ok: false; code: SellerListingMappingErrorCode } {
  if (value === null || value === undefined || value === "") return { ok: false, code: "REQUIRED" };

  const normalized = typeof value === "number" ? String(value) : normalizeDigits(value).trim();
  if (!/^\d+$/.test(normalized)) return { ok: false, code: "INVALID_NUMBER" };

  const year = Number(normalized);
  if (!Number.isSafeInteger(year)) return { ok: false, code: "INVALID_NUMBER" };
  if (year < LISTING_MIN_YEAR || year > LISTING_MAX_YEAR) {
    return { ok: false, code: "OUT_OF_RANGE" };
  }

  return { ok: true, year };
}

function parseMileage(
  value: string | number | null | undefined,
): { ok: true; km: number } | { ok: false; code: SellerListingMappingErrorCode } | null {
  if (value === null || value === undefined) return null;

  const normalized = typeof value === "number" ? String(value) : normalizeDigits(value).trim();
  if (normalized === "") return null;
  if (!/^\d+$/.test(normalized)) return { ok: false, code: "INVALID_NUMBER" };
  if (BigInt(normalized) > BigInt(INT4_MAX)) return { ok: false, code: "OUT_OF_RANGE" };

  return { ok: true, km: Number(normalized) };
}

/** Exact match against a verified table, ignoring surrounding whitespace and Latin case. */
function lookup<T>(table: Readonly<Record<string, T>>, value: string): T | undefined {
  const key = normalizeDigits(value).trim().toLowerCase();
  return table[key];
}

// ---------------------------------------------------------------------------
// Mapper
// ---------------------------------------------------------------------------

/**
 * Maps wizard form data to `CreateSellerListingDraftInput`.
 *
 * All problems are collected; the first failing field does not hide the rest.
 * The input object is never mutated and the returned values never alias it.
 */
export function mapSellerListingForm(
  form: SellerListingFormInput,
): SellerListingMappingResult {
  const errors: SellerListingMappingError[] = [];

  // slug — caller-supplied only
  const slug = text(form.slug);
  if (slug === "") {
    errors.push(failure("slug", "REQUIRED", form.slug));
  } else if (slug.length > SLUG_MAX_LENGTH || !SLUG_PATTERN.test(slug)) {
    errors.push(failure("slug", "UNSUPPORTED_VALUE", form.slug));
  }

  // title — kept verbatim, only emptiness is rejected
  const title = form.title ?? "";
  if (title.trim() === "") errors.push(failure("title", "REQUIRED", title));

  // description — the seller's own text, never composed; kept verbatim
  const description = form.description ?? "";
  if (description.trim() === "") {
    errors.push(failure("description", "REQUIRED", description));
  }

  // condition — explicit only, no default
  const conditionRaw = text(form.condition);
  let condition: SellerListingCondition | null = null;
  if (conditionRaw === "") {
    errors.push(failure("condition", "REQUIRED", form.condition));
  } else if (conditionRaw === "NEW" || conditionRaw === "USED") {
    condition = conditionRaw;
  } else {
    errors.push(failure("condition", "UNSUPPORTED_VALUE", form.condition));
  }

  // year — Gregorian pass-through with the backend's own range
  const yearResult = parseYear(form.year);
  if (!yearResult.ok) errors.push(failure("year", yearResult.code, form.year));

  // taxonomy UUIDs
  const categoryId = text(form.categoryId);
  const makeId = text(form.makeId);
  const modelId = text(form.modelId);

  if (categoryId === "") errors.push(failure("categoryId", "REQUIRED", form.categoryId));
  else if (!looksLikeUuid(categoryId)) {
    errors.push(failure("categoryId", "INVALID_UUID", form.categoryId));
  }

  if (makeId === "") errors.push(failure("makeId", "REQUIRED", form.makeId));
  else if (!looksLikeUuid(makeId)) errors.push(failure("makeId", "INVALID_UUID", form.makeId));

  if (modelId === "") errors.push(failure("modelId", "REQUIRED", form.modelId));
  else if (!looksLikeUuid(modelId)) errors.push(failure("modelId", "INVALID_UUID", form.modelId));

  // body type — only the eight approved catalog types, and only with its UUID
  const bodyTypeRaw = text(form.bodyType);
  const bodyTypeSlug = bodyTypeRaw === "" ? "" : BODY_TYPE_MAP[bodyTypeRaw];
  const bodyTypeId = text(form.bodyTypeId);

  if (bodyTypeRaw !== "" && bodyTypeSlug === undefined) {
    errors.push(failure("bodyType", "UNSUPPORTED_VALUE", form.bodyType));
  } else if (bodyTypeRaw !== "") {
    if (bodyTypeId === "") errors.push(failure("bodyType", "REQUIRED", form.bodyTypeId));
    else if (!looksLikeUuid(bodyTypeId)) {
      errors.push(failure("bodyType", "INVALID_UUID", form.bodyTypeId));
    }
  } else if (bodyTypeId !== "") {
    // A body-type UUID without the wizard value it belongs to cannot be verified.
    errors.push(failure("bodyType", "REQUIRED", form.bodyType));
  }

  // city — create-time only; free zones stay out of this phase
  const cityId = text(form.cityId);
  if (cityId !== "" && !looksLikeUuid(cityId)) {
    errors.push(failure("cityId", "INVALID_UUID", form.cityId));
  }

  // mileage
  const mileage = parseMileage(form.km);
  if (mileage && !mileage.ok) errors.push(failure("km", mileage.code, form.km));

  // gearbox
  const gearRaw = text(form.gear);
  let transmission: SellerListingTransmission | null = null;
  if (gearRaw !== "") {
    const mapped = lookup(GEAR_MAP, gearRaw);
    if (mapped === undefined) errors.push(failure("gear", "UNSUPPORTED_VALUE", form.gear));
    else transmission = mapped;
  }

  // fuel
  const fuelRaw = text(form.fuel);
  let fuelType: SellerListingFuelType | null = null;
  if (fuelRaw !== "") {
    const mapped = lookup(FUEL_MAP, fuelRaw);
    if (mapped === undefined) errors.push(failure("fuel", "UNSUPPORTED_VALUE", form.fuel));
    else fuelType = mapped;
  }

  // colour — plain backend string, never a numbered palette entry
  const colorValue = text(form.color);
  if (colorValue.length > COLOR_MAX_LENGTH) {
    errors.push(failure("color", "OUT_OF_RANGE", form.color));
  }

  // price
  const currencyKey = normalizeDigits(text(form.priceCurrency)).toLowerCase();
  const priceRaw = form.priceInput ?? "";
  let price: SellerListingPriceInput | undefined;
  let commercialPatch: UpdateSellerListingCommercialInput | null = null;

  if (currencyKey === "") {
    errors.push(failure("price", "REQUIRED", form.priceCurrency));
  } else if (currencyKey === NEGOTIABLE_CURRENCY) {
    if (text(priceRaw) !== "") {
      // The marketplace "negotiable" state has no amount; keeping one would be
      // an invented price.
      errors.push(failure("price", "UNSUPPORTED_VALUE", priceRaw));
    }
    commercialPatch = { priceNegotiable: true };
  } else {
    const currency = CURRENCY_MAP[currencyKey];
    if (currency === undefined) {
      errors.push(failure("price", "UNSUPPORTED_VALUE", form.priceCurrency));
    } else {
      const amount = parseAtomicAmount(priceRaw, CURRENCY_EXPONENT[currency]);
      if (!amount.ok) errors.push(failure("price", amount.code, priceRaw));
      else price = { amount: amount.amount, currency };
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  const input: CreateSellerListingDraftInput = {
    slug,
    title,
    description,
    condition: condition as SellerListingCondition,
    year: (yearResult as { ok: true; year: number }).year,
    categoryId,
    makeId,
    modelId,
    transmission,
    fuelType,
  };

  if (bodyTypeSlug !== undefined && bodyTypeSlug !== "") input.bodyTypeId = bodyTypeId;
  if (mileage && mileage.ok) input.mileageKm = mileage.km;
  if (colorValue !== "") input.color = colorValue;
  if (cityId !== "") input.cityId = cityId;
  if (price) input.price = price;

  return { ok: true, input, commercialPatch };
}
