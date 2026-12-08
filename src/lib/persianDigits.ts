/**
 * Persian digits for new public-listing UI (P4-05.4.1).
 *
 * Older components still keep their own local copies; this module is the
 * single place new code takes the helper from, so the detail page does not add
 * another copy. It only rewrites ASCII digits — no arithmetic, no rounding.
 */
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

export function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}
