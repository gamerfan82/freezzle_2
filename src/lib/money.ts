/**
 * Exact money handling for the public listing API (P4-05.3).
 *
 * `price.amount` arrives as an INTEGER string of the currency's smallest atomic
 * unit (`IRR`/`TOMAN` exponent 0, `USD`/`AED` exponent 2). It is never converted
 * to a JavaScript number: grouping and the decimal point are inserted by string
 * operations, so amounts above Number.MAX_SAFE_INTEGER stay exact and no
 * currency conversion happens here.
 */

export const CURRENCY_EXPONENTS = {
  IRR: 0,
  TOMAN: 0,
  USD: 2,
  AED: 2,
} as const;

export type CurrencyCode = keyof typeof CURRENCY_EXPONENTS;

/** Persian labels; the server never sends a display label. */
export const CURRENCY_LABELS: Record<CurrencyCode, string> = {
  IRR: "ریال",
  TOMAN: "تومان",
  USD: "دلار",
  AED: "درهم",
};

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(CURRENCY_EXPONENTS, value);
}

/** Canonical atomic amount: digits only, no sign, no separators, no decimals. */
export function isAtomicAmount(value: unknown): value is string {
  return typeof value === "string" && /^(0|[1-9]\d*)$/.test(value);
}

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/**
 * Turns a user-typed amount into the canonical integer string the API accepts
 * (`priceMin`/`priceMax` must be atomic-unit decimal strings).
 *
 * Returns `null` for anything that is not a whole non-negative amount, so a
 * value like `12.5` or `-3` is never silently rounded or sent.
 */
export function normalizeAtomicAmountInput(value: string): string | null {
  const mapped = String(value)
    .replace(/[۰-۹]/g, (digit) => String(FA_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(AR_DIGITS.indexOf(digit)))
    .replace(/[,٬\s_]/g, "");

  if (!/^\d+$/.test(mapped)) return null;
  const trimmed = mapped.replace(/^0+(?=\d)/, "");
  return trimmed === "" ? null : trimmed;
}

/** Inserts `,` every three digits from the right. */
function groupThousands(digits: string): string {
  const plain = digits.replace(/^0+(?=\d)/, "");
  return plain.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Formats an atomic amount for display without arithmetic.
 *
 * `formatAtomicAmount("1250000000", "TOMAN")` → `"1,250,000,000"`.
 * `formatAtomicAmount("12345", "USD")` → `"123.45"` (cents, exponent 2).
 *
 * Returns `null` when the amount is not a canonical atomic string.
 */
export function formatAtomicAmount(amount: string, currency: CurrencyCode): string | null {
  if (!isAtomicAmount(amount)) return null;

  const exponent = CURRENCY_EXPONENTS[currency];
  if (exponent === 0) return groupThousands(amount);

  const padded = amount.padStart(exponent + 1, "0");
  const major = padded.slice(0, -exponent);
  const minor = padded.slice(-exponent);
  return `${groupThousands(major || "0")}.${minor}`;
}
