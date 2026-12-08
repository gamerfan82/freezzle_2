import type { TransformFnParams } from 'class-transformer';

/**
 * Query-string transforms for the public marketplace API.
 *
 * The global `ValidationPipe` runs with `transform: true`, so a transform that
 * returns the raw string leaves validation to reject it. That is intentional:
 * nothing is coerced silently. `"1"` is not a boolean, `"1.5"` is not a mileage
 * and `""` is not zero — a client that means `true` must send `true`.
 */

const CANONICAL_NON_NEGATIVE_INTEGER = /^(0|[1-9]\d{0,8})$/;

/** `?flag=true` / `?flag=false` only. Anything else is returned unchanged. */
export function parseStrictBoolean({ value }: TransformFnParams): unknown {
  if (value === undefined || value === null) return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

/**
 * Digits only, no sign, no decimals, no exponent, no leading zeros.
 * Unparseable input becomes `NaN` so `@IsInt` reports it as a 400.
 */
export function parseStrictInteger({ value }: TransformFnParams): unknown {
  if (value === undefined || value === null) return value;
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && CANONICAL_NON_NEGATIVE_INTEGER.test(value)) {
    return Number(value);
  }
  return Number.NaN;
}

/** `?transmission=MANUAL,AUTOMATIC` or a repeated parameter, both accepted. */
export function parseCsv({ value }: TransformFnParams): unknown {
  if (value === undefined || value === null) return value;
  if (typeof value !== 'string') return value;
  return value.split(',').map((part) => part.trim());
}
