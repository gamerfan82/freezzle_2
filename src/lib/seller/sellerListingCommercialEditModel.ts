/**
 * P4-06.8.5 — commercial editing of an existing server-backed listing.
 *
 * The contract is `PATCH /seller/listings/:id/commercial`
 * (`UpdateListingCommercialDto` → `ListingService.updateCommercial`):
 *
 * - `price` is the pair `{ amount, currency, negotiable? }`; `amount` is an
 *   INTEGER atomic-unit decimal string (`^(0|[1-9]\d*)$`, at most 10^15).
 *   `price: null` clears amount *and* currency (the database CHECK makes a
 *   half-pair unrepresentable), an omitted `price` keeps the stored pair;
 * - `priceNegotiable` is the flag-only form. The DTO applies the top-level flag
 *   *after* the nested one, so a request never carries both: the nested value is
 *   used while the price is written, the top-level one while it is not;
 * - `mileageKm` is an `int4` non-negative integer; omitted keeps it, `null`
 *   clears it. Mileage is never part of the content endpoint and is never
 *   derived from anything;
 * - the endpoint touches only these columns: it never changes the status and
 *   never bumps `contentUpdatedAt`, so a PUBLISHED listing stays published and
 *   no re-review is triggered;
 * - `DRAFT`, `PENDING_REVIEW`, `PUBLISHED` and `REJECTED` are editable;
 *   `SOLD`/`ARCHIVED`/`SUSPENDED` are not, and an unknown status fails closed.
 *
 * Money never touches `Number`: display amounts are parsed into atomic units by
 * string operations (`toSellerAtomicAmount`) with `BigInt` used only for the
 * range check, and stored amounts are rendered back with `toSellerDisplayAmount`
 * / `formatAtomicAmount`. There is no rounding, no currency conversion and no
 * exchange-rate lookup anywhere in this module.
 *
 * With no concurrency token on the server, an ambiguous PATCH is never retried
 * blindly: the caller re-reads the detail and compares the intended commercial
 * values with what the server reports (`reconcileSellerCommercialUpdate`).
 */
import { ApiError } from "../api/client";
import {
  classifySellerApiError,
  fetchSellerListing,
  type SellerListing,
  type SellerListingCurrency,
  type UpdateSellerListingCommercialInput,
} from "../api/sellerListings";
import {
  CURRENCY_EXPONENTS,
  CURRENCY_LABELS,
  formatAtomicAmount,
  isAtomicAmount,
  isCurrencyCode,
} from "../money";
import { isSellerListingDetailPayload } from "./sellerListingDetailModel";
import {
  sellerListingStatusLabel,
  type SellerListingsErrorKind,
} from "./sellerListingListModel";

// ---------------------------------------------------------------------------
// Backend limits
// ---------------------------------------------------------------------------

/**
 * `MAX_ATOMIC_UNITS` in `apps/api/src/marketplace/money/money.ts`.
 * Built with `BigInt()` because the app's TS target (ES2017) has no literals.
 */
export const SELLER_COMMERCIAL_MAX_ATOMIC_UNITS = BigInt("1000000000000000");

/** `INT4_MAX`: the `mileageKm` column and the DTO's `@Max`. */
export const SELLER_COMMERCIAL_MILEAGE_MAX = 2_147_483_647;

export const SELLER_COMMERCIAL_CURRENCIES: readonly SellerListingCurrency[] = [
  "TOMAN",
  "IRR",
  "USD",
  "AED",
];

// ---------------------------------------------------------------------------
// Status eligibility
// ---------------------------------------------------------------------------

/**
 * `COMMERCIALLY_EDITABLE_STATUSES` in `listing.service.ts`. `SUSPENDED` is not
 * here either: a moderator suspended the listing, so the seller cannot re-price
 * their way around it.
 */
export const SELLER_COMMERCIAL_EDITABLE_STATUSES: readonly string[] = [
  "DRAFT",
  "PENDING_REVIEW",
  "PUBLISHED",
  "REJECTED",
];

export const SELLER_COMMERCIAL_READ_ONLY_STATUSES: readonly string[] = [
  "SUSPENDED",
  "SOLD",
  "ARCHIVED",
];

/**
 * Commercial edits do not re-open moderation, so a published listing keeps its
 * status (and its public page).
 */
export const SELLER_COMMERCIAL_PUBLISHED_NOTICE =
  "این آگهی منتشرشده است؛ تغییر قیمت و کارکرد، وضعیت انتشار آن را تغییر نمی‌دهد و بازبینی محتوا را آغاز نمی‌کند.";

export type SellerCommercialEditabilityReason =
  | "editable"
  | "read-only-status"
  | "unknown-status";

export interface SellerCommercialEditability {
  editable: boolean;
  status: string | null;
  statusLabel: string;
  reason: SellerCommercialEditabilityReason;
  notice: string | null;
}

/**
 * Decides eligibility from the fetched status only. The matrix is the same as
 * the content one because the backend defines both lists identically, but the
 * copy here covers the commercial fields (and the status block on the page).
 */
export function describeSellerCommercialEditability(dto: {
  status?: unknown;
}): SellerCommercialEditability {
  const status = typeof dto.status === "string" ? dto.status : null;
  const statusLabel = sellerListingStatusLabel(status);

  if (status !== null && SELLER_COMMERCIAL_EDITABLE_STATUSES.includes(status)) {
    return {
      editable: true,
      status,
      statusLabel,
      reason: "editable",
      notice: status === "PUBLISHED" ? SELLER_COMMERCIAL_PUBLISHED_NOTICE : null,
    };
  }

  if (status !== null && SELLER_COMMERCIAL_READ_ONLY_STATUSES.includes(status)) {
    return {
      editable: false,
      status,
      statusLabel,
      reason: "read-only-status",
      notice: `این آگهی در وضعیت «${statusLabel}» است؛ محتوا، قیمت و کارکرد آن قابل ویرایش نیست.`,
    };
  }

  return {
    editable: false,
    status,
    statusLabel,
    reason: "unknown-status",
    notice:
      "وضعیت این آگهی قابل تشخیص نیست؛ برای جلوگیری از تغییر نادرست، ویرایش محتوا، قیمت و کارکرد غیرفعال است.",
  };
}

// ---------------------------------------------------------------------------
// Stored price, exactly as the server sent it
// ---------------------------------------------------------------------------

export type SellerCommercialPriceKind =
  | "none"
  | "fixed"
  | "negotiable-with-amount"
  | "negotiable-without-amount";

export interface SellerCommercialPriceView {
  kind: SellerCommercialPriceKind;
  label: string;
  /** Canonical atomic-unit string, never a number, never rounded. */
  amount: string | null;
  currency: SellerListingCurrency | null;
  currencyLabel: string | null;
  /** Exact decimal in major units, built by string insertion (no arithmetic). */
  displayAmount: string | null;
  /** Grouped for reading only. */
  formattedAmount: string | null;
  negotiable: boolean;
}

interface StoredPrice {
  amount: string | null;
  currency: SellerListingCurrency | null;
  negotiable: boolean;
}

/**
 * Reads the stored price pair. A half-pair is unrepresentable in the database,
 * so it is treated as "no price" rather than as a value that could be silently
 * rewritten.
 */
function readStoredPrice(price: unknown): StoredPrice {
  const source = price && typeof price === "object" ? (price as Partial<SellerListing["price"]>) : {};
  const amount =
    typeof source.amount === "string" && isAtomicAmount(source.amount) ? source.amount : null;
  const currency = isCurrencyCode(source.currency) ? source.currency : null;
  const paired = amount !== null && currency !== null;

  return {
    amount: paired ? amount : null,
    currency: paired ? currency : null,
    negotiable: source.negotiable === true,
  };
}

/** `1250000` + USD → `12500.00`; TOMAN/IRR keep their whole units. Pure strings. */
export function toSellerDisplayAmount(
  amount: string,
  currency: SellerListingCurrency,
): string | null {
  if (!isAtomicAmount(amount)) return null;

  const exponent = CURRENCY_EXPONENTS[currency];
  if (exponent === 0) return amount;

  const padded = amount.padStart(exponent + 1, "0");
  return `${padded.slice(0, -exponent)}.${padded.slice(-exponent)}`;
}

/**
 * Describes the four product states without inventing anything:
 * no price, a fixed price, negotiable with an amount, negotiable without one.
 */
export function describeSellerCommercialPrice(price: unknown): SellerCommercialPriceView {
  const stored = readStoredPrice(price);
  const hasAmount = stored.amount !== null && stored.currency !== null;

  const kind: SellerCommercialPriceKind = hasAmount
    ? stored.negotiable
      ? "negotiable-with-amount"
      : "fixed"
    : stored.negotiable
      ? "negotiable-without-amount"
      : "none";

  return {
    kind,
    label: SELLER_COMMERCIAL_PRICE_KIND_LABELS[kind],
    amount: stored.amount,
    currency: stored.currency,
    currencyLabel: stored.currency ? CURRENCY_LABELS[stored.currency] : null,
    displayAmount:
      stored.amount && stored.currency ? toSellerDisplayAmount(stored.amount, stored.currency) : null,
    formattedAmount:
      stored.amount && stored.currency ? formatAtomicAmount(stored.amount, stored.currency) : null,
    negotiable: stored.negotiable,
  };
}

export const SELLER_COMMERCIAL_PRICE_KIND_LABELS: Record<SellerCommercialPriceKind, string> = {
  none: "بدون قیمت",
  fixed: "قیمت ثابت",
  "negotiable-with-amount": "قابل مذاکره (با مبلغ)",
  "negotiable-without-amount": "قابل مذاکره (بدون مبلغ)",
};

// ---------------------------------------------------------------------------
// Display amount → atomic units (exact, string-only)
// ---------------------------------------------------------------------------

export type SellerCommercialAmountError =
  | "REQUIRED"
  | "INVALID_FORMAT"
  | "TOO_MANY_DECIMALS"
  | "OUT_OF_RANGE";

export type SellerCommercialAmountResult =
  | { ok: true; amount: string }
  | { ok: false; code: SellerCommercialAmountError };

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/**
 * Parses a seller-typed amount in the currency's **major** unit into the
 * canonical atomic-unit string the API takes.
 *
 * `"1,250,000"` + TOMAN → `"1250000"`, `"12345.5"` + USD → `"1234550"`.
 * Persian/Arabic-Indic digits and `٬`/`,`/spaces are normalized; a value with
 * more decimals than the currency allows, a sign, an exponent or any other
 * character is rejected instead of rounded or truncated. Only the range check
 * uses `BigInt`; no arithmetic happens on the value itself.
 */
export function toSellerAtomicAmount(
  input: string,
  currency: SellerListingCurrency,
): SellerCommercialAmountResult {
  const normalized = String(input)
    .replace(/[۰-۹]/g, (digit) => String(FA_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(AR_DIGITS.indexOf(digit)))
    .replace(/[,٬\s_\u200c]/g, "")
    .replace(/٫/g, ".");

  if (normalized === "") return { ok: false, code: "REQUIRED" };
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return { ok: false, code: "INVALID_FORMAT" };

  const [wholePart = "", fractionPart = ""] = normalized.split(".");
  const exponent = CURRENCY_EXPONENTS[currency];
  if (fractionPart.length > exponent) return { ok: false, code: "TOO_MANY_DECIMALS" };

  const whole = wholePart.replace(/^0+(?=\d)/, "");
  const digits = `${whole}${fractionPart.padEnd(exponent, "0")}`.replace(/^0+(?=\d)/, "");
  const canonical = digits === "" ? "0" : digits;

  if (!isAtomicAmount(canonical)) return { ok: false, code: "INVALID_FORMAT" };
  if (BigInt(canonical) > SELLER_COMMERCIAL_MAX_ATOMIC_UNITS) {
    return { ok: false, code: "OUT_OF_RANGE" };
  }

  return { ok: true, amount: canonical };
}

// ---------------------------------------------------------------------------
// Form values
// ---------------------------------------------------------------------------

export type SellerCommercialPriceMode = "none" | "fixed" | "negotiable";

export interface SellerCommercialFormValues {
  /** No price / fixed price / negotiable (with or without an amount). */
  priceMode: SellerCommercialPriceMode;
  /** Major-unit amount as typed; empty means "no amount". */
  amount: string;
  /** Selected currency code, or `""` when nothing is selected. */
  currency: string;
  /** Mileage as typed; empty means "no mileage" (an explicit clear if stored). */
  mileageKm: string;
}

/** Seeds the form from the fetched DTO, so an untouched form is a no-op. */
export function toSellerCommercialFormValues(dto: SellerListing): SellerCommercialFormValues {
  const stored = readStoredPrice(dto.price);
  const hasAmount = stored.amount !== null && stored.currency !== null;

  return {
    priceMode: hasAmount ? (stored.negotiable ? "negotiable" : "fixed") : stored.negotiable ? "negotiable" : "none",
    amount:
      stored.amount && stored.currency
        ? (toSellerDisplayAmount(stored.amount, stored.currency) ?? "")
        : "",
    currency: stored.currency ?? "",
    mileageKm:
      typeof dto.mileageKm === "number" && Number.isFinite(dto.mileageKm)
        ? String(dto.mileageKm)
        : "",
  };
}

// ---------------------------------------------------------------------------
// Payload mapping
// ---------------------------------------------------------------------------

export type SellerCommercialField = "price" | "priceNegotiable" | "mileageKm";

export const SELLER_COMMERCIAL_FIELDS: readonly SellerCommercialField[] = [
  "price",
  "priceNegotiable",
  "mileageKm",
];

export const SELLER_COMMERCIAL_FIELD_LABELS: Record<SellerCommercialField, string> = {
  price: "قیمت",
  priceNegotiable: "وضعیت مذاکره",
  mileageKm: "کارکرد",
};

/** The controls a field error can be shown on. */
export type SellerCommercialControl = "priceMode" | "amount" | "currency" | "mileageKm";

export type SellerCommercialErrorCode =
  | "AMOUNT_REQUIRED"
  | "INVALID_AMOUNT"
  | "TOO_MANY_DECIMALS"
  | "AMOUNT_OUT_OF_RANGE"
  | "CURRENCY_REQUIRED"
  | "INVALID_CURRENCY"
  | "INVALID_MILEAGE"
  | "MILEAGE_OUT_OF_RANGE";

export interface SellerCommercialFieldError {
  field: SellerCommercialControl;
  code: SellerCommercialErrorCode;
}

/**
 * The values this edit intends to write. `undefined` means "untouched"; it is
 * what the ambiguous-outcome reconciliation compares against a fresh read.
 */
export interface SellerCommercialIntent {
  price?: { amount: string | null; currency: SellerListingCurrency | null };
  negotiable?: boolean;
  mileageKm?: number | null;
}

export type SellerCommercialPatchResult =
  | {
      ok: true;
      payload: UpdateSellerListingCommercialInput;
      changed: SellerCommercialField[];
      intended: SellerCommercialIntent;
    }
  | { ok: false; reason: "invalid"; errors: SellerCommercialFieldError[] }
  | { ok: false; reason: "no-changes" };

/** Digits only: the controls may receive Persian or Arabic-Indic digits. */
function normalizeDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String(FA_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(AR_DIGITS.indexOf(digit)));
}

function amountErrorCode(code: SellerCommercialAmountError): SellerCommercialErrorCode {
  switch (code) {
    case "REQUIRED":
      return "AMOUNT_REQUIRED";
    case "TOO_MANY_DECIMALS":
      return "TOO_MANY_DECIMALS";
    case "OUT_OF_RANGE":
      return "AMOUNT_OUT_OF_RANGE";
    default:
      return "INVALID_AMOUNT";
  }
}

/**
 * Builds the exact `PATCH /seller/listings/:id/commercial` body.
 *
 * Only fields whose value differs from the fetched baseline are emitted, and
 * the nested and top-level negotiable forms are never mixed: when the price is
 * written the flag travels inside `price`, otherwise it travels top-level.
 * `title`, `description`, taxonomy, `attributes`, location, media and status
 * are structurally unreachable here — the payload object only ever receives the
 * three commercial keys below.
 */
export function buildSellerCommercialPatch(
  baseline: SellerListing,
  values: SellerCommercialFormValues,
): SellerCommercialPatchResult {
  const errors: SellerCommercialFieldError[] = [];
  const stored = readStoredPrice(baseline.price);
  const baselineMileage =
    typeof baseline.mileageKm === "number" && Number.isFinite(baseline.mileageKm)
      ? baseline.mileageKm
      : null;

  // 1. Resolve the intended price state from the mode -----------------------
  const mode = values.priceMode;
  const amountText = values.amount.trim();
  const currencyText = values.currency.trim();

  let nextAmount: string | null = null;
  let nextCurrency: SellerListingCurrency | null = null;
  const nextNegotiable = mode === "negotiable";

  if (mode !== "none") {
    if (amountText === "") {
      // A fixed price needs an amount; a negotiable one may be amount-free
      // (that is the "negotiable without a number" state the product shows).
      if (mode === "fixed") errors.push({ field: "amount", code: "AMOUNT_REQUIRED" });
    } else if (currencyText === "") {
      errors.push({ field: "currency", code: "CURRENCY_REQUIRED" });
    } else if (!isCurrencyCode(currencyText)) {
      errors.push({ field: "currency", code: "INVALID_CURRENCY" });
    } else {
      const parsed = toSellerAtomicAmount(amountText, currencyText);
      if (parsed.ok) {
        nextAmount = parsed.amount;
        nextCurrency = currencyText;
      } else {
        errors.push({ field: "amount", code: amountErrorCode(parsed.code) });
      }
    }
  }

  // 2. Resolve mileage ------------------------------------------------------
  const mileageText = normalizeDigits(values.mileageKm).trim();
  let nextMileage: number | null = null;

  if (mileageText !== "") {
    if (!/^\d+$/.test(mileageText)) {
      errors.push({ field: "mileageKm", code: "INVALID_MILEAGE" });
    } else {
      const parsed = Number(mileageText);
      if (
        !Number.isSafeInteger(parsed) ||
        parsed < 0 ||
        parsed > SELLER_COMMERCIAL_MILEAGE_MAX
      ) {
        errors.push({ field: "mileageKm", code: "MILEAGE_OUT_OF_RANGE" });
      } else {
        nextMileage = parsed;
      }
    }
  }

  if (errors.length > 0) return { ok: false, reason: "invalid", errors };

  // 3. Diff against the baseline -------------------------------------------
  const payload: UpdateSellerListingCommercialInput = {};
  const changed: SellerCommercialField[] = [];
  const intended: SellerCommercialIntent = {};

  // The pair is written or cleared as a whole: amount and currency never travel
  // apart, exactly like the database CHECK requires.
  const nextPair =
    nextAmount !== null && nextCurrency !== null
      ? { amount: nextAmount, currency: nextCurrency }
      : null;

  const priceChanged =
    (nextPair?.amount ?? null) !== stored.amount ||
    (nextPair?.currency ?? null) !== stored.currency;
  const flagChanged = nextNegotiable !== stored.negotiable;

  if (priceChanged) {
    changed.push("price");
    intended.price = {
      amount: nextPair?.amount ?? null,
      currency: nextPair?.currency ?? null,
    };

    if (nextPair === null) {
      // The pair is removed. A flag change cannot ride inside a null price, so
      // it is the top-level key — and the nested form is not sent at all.
      payload.price = null;
      if (flagChanged) {
        payload.priceNegotiable = nextNegotiable;
        intended.negotiable = nextNegotiable;
        changed.push("priceNegotiable");
      }
    } else {
      // One nested, self-consistent price object; no top-level duplicate.
      payload.price = flagChanged ? { ...nextPair, negotiable: nextNegotiable } : nextPair;
      if (flagChanged) {
        intended.negotiable = nextNegotiable;
        changed.push("priceNegotiable");
      }
    }
  } else if (flagChanged) {
    // Flag-only update: the documented top-level form.
    payload.priceNegotiable = nextNegotiable;
    intended.negotiable = nextNegotiable;
    changed.push("priceNegotiable");
  }

  if (nextMileage !== baselineMileage) {
    payload.mileageKm = nextMileage;
    intended.mileageKm = nextMileage;
    changed.push("mileageKm");
  }

  if (changed.length === 0) return { ok: false, reason: "no-changes" };

  return { ok: true, payload, changed, intended };
}

// ---------------------------------------------------------------------------
// Ambiguous outcomes
// ---------------------------------------------------------------------------

export type SellerCommercialReconcileOutcome =
  | { state: "applied"; dto: SellerListing }
  | { state: "not-applied"; dto: SellerListing }
  | { state: "conflict"; dto: SellerListing }
  | { state: "unverified" };

function sameNullable<T>(actual: T | null, expected: T | null): boolean {
  return actual === expected;
}

/**
 * Whether the freshly read listing still carries the commercial values this
 * edit was prepared against.
 *
 * Commercial only: a content change in another tab must not block a price
 * update, but a changed price or mileage means this form's baseline is stale.
 */
export function sellerCommercialBaselineMatches(
  current: SellerListing,
  baseline: SellerListing,
): boolean {
  const a = readStoredPrice(current.price);
  const b = readStoredPrice(baseline.price);
  const mileage = (dto: SellerListing) =>
    typeof dto.mileageKm === "number" && Number.isFinite(dto.mileageKm) ? dto.mileageKm : null;

  return (
    sameNullable(a.amount, b.amount) &&
    sameNullable(a.currency, b.currency) &&
    a.negotiable === b.negotiable &&
    sameNullable(mileage(current), mileage(baseline))
  );
}

/** How many intended commercial values the server now reports. */
export function countMatchingCommercialFields(
  dto: SellerListing,
  intended: SellerCommercialIntent,
): { matched: number; total: number } {
  const stored = readStoredPrice(dto.price);
  let matched = 0;
  let total = 0;

  if (intended.price !== undefined) {
    total += 1;
    if (
      sameNullable(stored.amount, intended.price.amount) &&
      sameNullable(stored.currency, intended.price.currency)
    ) {
      matched += 1;
    }
  }

  if (intended.negotiable !== undefined) {
    total += 1;
    if (stored.negotiable === intended.negotiable) matched += 1;
  }

  if (intended.mileageKm !== undefined) {
    total += 1;
    const mileage =
      typeof dto.mileageKm === "number" && Number.isFinite(dto.mileageKm) ? dto.mileageKm : null;
    if (sameNullable(mileage, intended.mileageKm)) matched += 1;
  }

  return { matched, total };
}

/**
 * Resolves an ambiguous commercial PATCH by reading the listing again.
 *
 * - every intended value is present → the write landed;
 * - none is → it did not land (an explicit retry is safe);
 * - some are → the listing changed unexpectedly: a conflict, never an
 *   automatic second PATCH;
 * - the re-read fails or is for another listing → unverified, which also never
 *   leads to another PATCH.
 */
export async function reconcileSellerCommercialUpdate(input: {
  listingId: string;
  intended: SellerCommercialIntent;
  fetchDetail?: (listingId: string) => Promise<SellerListing>;
}): Promise<SellerCommercialReconcileOutcome> {
  const fetchDetail = input.fetchDetail ?? fetchSellerListing;

  let dto: SellerListing;
  try {
    dto = await fetchDetail(input.listingId);
  } catch {
    return { state: "unverified" };
  }

  if (!isSellerListingDetailPayload(dto, input.listingId)) return { state: "unverified" };

  const { matched, total } = countMatchingCommercialFields(dto, input.intended);
  if (total === 0) return { state: "not-applied", dto };
  if (matched === total) return { state: "applied", dto };
  if (matched === 0) return { state: "not-applied", dto };
  return { state: "conflict", dto };
}

// ---------------------------------------------------------------------------
// Backend validation errors → the controls they belong to
// ---------------------------------------------------------------------------

/**
 * The field paths `UpdateListingCommercialDto` can blame.
 *
 * The backend's `ValidationPipe` answers a 400 with
 * `{ statusCode, error, message, path, method, timestamp, requestId }` — there
 * is no `field` key at all: class-validator's messages are the only place the
 * path appears, and the DTO writes it as the message prefix
 * (`price.amount must be …`). Domain failures (`ListingInputError`,
 * `InvalidMoneyError`) are different: they carry a machine-readable `code` and
 * sometimes a `field`, but never a reliable one for every error.
 *
 * Nested paths are therefore read from the prefix and never flattened:
 * `price.amount` is the amount control, `price` is the price group as a whole,
 * and anything unrecognised stays a form-level message instead of being shown
 * on a field that the backend did not name.
 */
export const SELLER_COMMERCIAL_VALIDATION_PATHS = [
  "price",
  "price.amount",
  "price.currency",
  "price.negotiable",
  "priceNegotiable",
  "mileageKm",
] as const;

export type SellerCommercialValidationPath = (typeof SELLER_COMMERCIAL_VALIDATION_PATHS)[number];

/** `null` means the path describes the price group, not one single control. */
const SELLER_COMMERCIAL_CONTROL_BY_PATH: Record<
  SellerCommercialValidationPath,
  SellerCommercialControl | null
> = {
  price: null,
  "price.amount": "amount",
  "price.currency": "currency",
  "price.negotiable": "priceMode",
  priceNegotiable: "priceMode",
  mileageKm: "mileageKm",
};

/** Persian copy for a resolved path; the backend text is kept beside it. */
const SELLER_COMMERCIAL_VALIDATION_MESSAGES: Record<SellerCommercialValidationPath, string> = {
  price: "قیمت ارسال‌شده پذیرفته نشد؛ مبلغ و واحد پول را دوباره بررسی کنید.",
  "price.amount": "مبلغ ارسال‌شده پذیرفته نشد.",
  "price.currency": "واحد پول انتخاب‌شده پذیرفته نشد.",
  "price.negotiable": "وضعیت مذاکره ارسال‌شده پذیرفته نشد.",
  priceNegotiable: "وضعیت مذاکره ارسال‌شده پذیرفته نشد.",
  mileageKm: "کارکرد ارسال‌شده پذیرفته نشد.",
};

export interface SellerCommercialValidationIssue {
  /** The backend path, when it could be read reliably; `null` otherwise. */
  path: SellerCommercialValidationPath | null;
  /** The control that shows it; `null` means form-level. */
  control: SellerCommercialControl | null;
  /** The backend's own text, preserved verbatim and never discarded. */
  backendMessage: string;
  /** What the seller reads. */
  message: string;
}

function isSellerCommercialValidationPath(value: string): value is SellerCommercialValidationPath {
  return (SELLER_COMMERCIAL_VALIDATION_PATHS as readonly string[]).includes(value);
}

function resolveSellerCommercialValidationPath(
  value: string | null,
): SellerCommercialValidationPath | null {
  if (value === null) return null;
  const trimmed = value.trim();
  return isSellerCommercialValidationPath(trimmed) ? trimmed : null;
}

/** `"price.amount must be …"` → `"price.amount"`; `"invalid"` → `"invalid"`. */
function leadingSellerCommercialPath(message: string): string | null {
  const match = /^([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)*)/.exec(message.trim());
  return match?.[1] ?? null;
}

/**
 * Every message the backend returned, in order.
 *
 * `ApiError.message` alone is only the first entry of a `ValidationPipe` array,
 * so the body is read here: dropping the rest would hide failures silently.
 */
function sellerCommercialValidationMessages(error: ApiError): string[] {
  const body = error.body;
  const payload = body && typeof body === "object" ? (body as { message?: unknown }) : null;
  const raw = payload?.message;
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];

  const messages = list
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item !== "");

  if (messages.length > 0) return messages;
  return error.message && error.message.trim() !== "" ? [error.message.trim()] : [];
}

/**
 * Maps a 400 validation failure onto the commercial controls.
 *
 * Each message is resolved from its own path prefix first (that is what a
 * `ValidationPipe` body carries) and only then from `error.field`.
 * `price.amount` can only ever reach the amount control and `mileageKm` only
 * the mileage one; an unrecognised path becomes a form-level issue with the
 * backend's text intact, so nothing is guessed and nothing is swallowed.
 * Non-validation failures produce an empty list.
 */
export function describeSellerCommercialValidation(error: unknown): SellerCommercialValidationIssue[] {
  if (!(error instanceof ApiError) || error.status !== 400) return [];

  const fallback = typeof error.field === "string" ? error.field : null;

  return sellerCommercialValidationMessages(error).map((backendMessage) => {
    const path =
      resolveSellerCommercialValidationPath(leadingSellerCommercialPath(backendMessage)) ??
      resolveSellerCommercialValidationPath(fallback);

    return {
      path,
      control: path ? SELLER_COMMERCIAL_CONTROL_BY_PATH[path] : null,
      backendMessage,
      message: path
        ? SELLER_COMMERCIAL_VALIDATION_MESSAGES[path]
        : `اعتبارسنجی سرور این مقدار را نپذیرفت: ${backendMessage}`,
    };
  });
}

/** First message per control, so two constraints never overwrite each other. */
export function sellerCommercialControlErrors(
  issues: readonly SellerCommercialValidationIssue[],
): Partial<Record<SellerCommercialControl, string>> {
  const errors: Partial<Record<SellerCommercialControl, string>> = {};

  for (const issue of issues) {
    if (!issue.control) continue;
    if (!errors[issue.control]) errors[issue.control] = issue.message;
  }

  return errors;
}

/** Issues that belong to no single control (the price group, or no known path). */
export function sellerCommercialFormErrors(
  issues: readonly SellerCommercialValidationIssue[],
): SellerCommercialValidationIssue[] {
  return issues.filter((issue) => issue.control === null);
}

/**
 * Editing a control clears its message only — the amount text never removes a
 * mileage error. The price group clears once any price control is edited.
 */
export function clearSellerCommercialValidationForControl(
  issues: readonly SellerCommercialValidationIssue[],
  control: SellerCommercialControl,
): SellerCommercialValidationIssue[] {
  const priceControls: readonly SellerCommercialControl[] = ["priceMode", "amount", "currency"];
  const inPriceGroup = priceControls.includes(control);

  return issues.filter((issue) => {
    if (issue.control === control) return false;
    if (issue.control === null && issue.path === "price" && inPriceGroup) return false;
    return true;
  });
}

// ---------------------------------------------------------------------------
// Submit failures
// ---------------------------------------------------------------------------

export type SellerCommercialSubmitAction = "form" | "reload" | "reconcile" | "retry" | "none";

export interface SellerCommercialSubmitError {
  kind: SellerListingsErrorKind | "conflict" | "ambiguous";
  message: string;
  /** The control the backend blamed, when it named one. */
  field: SellerCommercialControl | null;
  action: SellerCommercialSubmitAction;
  /**
   * The individual validation messages, mapped to their own controls. Empty for
   * every failure that is not a 400 validation error.
   */
  validation?: SellerCommercialValidationIssue[];
}

const CONFLICT_MESSAGE =
  "قیمت یا کارکرد این آگهی در وضعیت فعلی قابل ویرایش نیست (ممکن است وضعیت آن تغییر کرده باشد). صفحه آگهی را دوباره بارگذاری کنید.";

function firstBlamedControl(
  issues: readonly SellerCommercialValidationIssue[],
): SellerCommercialControl | null {
  const errors = sellerCommercialControlErrors(issues);
  const controls: readonly SellerCommercialControl[] = ["amount", "currency", "priceMode", "mileageKm"];
  return controls.find((control) => Boolean(errors[control])) ?? null;
}

/** Classifies a failed commercial PATCH. A 409 always asks for a reload. */
export function describeSellerCommercialSubmitError(error: unknown): SellerCommercialSubmitError {
  if (error instanceof ApiError && error.status === 409) {
    return { kind: "conflict", message: CONFLICT_MESSAGE, field: null, action: "reload" };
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
    case "validation": {
      // The field mapping comes from the response itself (see
      // `describeSellerCommercialValidation`); a 400 is never retried
      // automatically and never turned into a success.
      const validation = describeSellerCommercialValidation(error);
      return {
        kind,
        message:
          validation.length > 0
            ? "برخی مقادیر پذیرفته نشد. پیام‌های مشخص‌شده را اصلاح کنید؛ تا آن زمان تغییری ارسال نمی‌شود."
            : "برخی مقادیر پذیرفته نشد. موارد مشخص‌شده را اصلاح کنید.",
        field: firstBlamedControl(validation),
        action: "form",
        validation,
      };
    }
    case "invalid-state":
    case "slug-conflict":
      return { kind: "conflict", message: CONFLICT_MESSAGE, field: null, action: "reload" };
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

/**
 * The result banner. A commercial edit never changes the review state, so the
 * message never claims a return to moderation.
 */
export function sellerCommercialSavedMessage(statusAfter: string | null): string {
  if (statusAfter === "PUBLISHED") {
    return "تغییرات قیمت و کارکرد ذخیره شد. این آگهی همچنان منتشرشده است و بازبینی محتوا لازم نیست.";
  }
  return "تغییرات قیمت و کارکرد ذخیره شد و وضعیت بررسی آگهی تغییر نکرد.";
}
