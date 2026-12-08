import type { Currency } from '@prisma/client';

/**
 * Number of decimal digits in each currency's atomic unit.
 *
 * `TOMAN` and `IRR` have no subdivision in practice, so the stored integer is
 * the whole unit. `USD` is stored in cents and `AED` in fils. The names come
 * from this contract, not from a "minor units" convention, which is why the
 * column is called `priceAtomicUnits`.
 */
export const CURRENCY_EXPONENT: Readonly<Record<Currency, number>> = Object.freeze({
  IRR: 0,
  TOMAN: 0,
  USD: 2,
  AED: 2,
});

/** Upper bound for a stored price: 10^15 atomic units. */
export const MAX_ATOMIC_UNITS = 1_000_000_000_000_000n;

export type MoneyErrorCode =
  'INVALID_FORMAT' | 'NOT_INTEGER' | 'NEGATIVE' | 'OUT_OF_RANGE' | 'TOO_MANY_DECIMALS';

export class InvalidMoneyError extends Error {
  constructor(
    readonly code: MoneyErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'InvalidMoneyError';
  }
}

const ATOMIC_INTEGER_PATTERN = /^(0|[1-9]\d*)$/;
const DISPLAY_DECIMAL_PATTERN = /^(0|[1-9]\d*)(?:\.(\d+))?$/;

/**
 * Parses an atomic-unit amount coming from an API payload.
 *
 * Accepts only a non-negative integer as a canonical decimal string (or a
 * bigint). Fractions, signs, exponent notation, whitespace and leading zeros are
 * rejected rather than silently rounded or truncated.
 */
export function parseAtomicAmount(value: unknown): bigint {
  if (typeof value === 'bigint') {
    return assertRange(value);
  }

  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      throw new InvalidMoneyError(
        Number.isInteger(value) ? 'OUT_OF_RANGE' : 'NOT_INTEGER',
        'Price must be an integer number of atomic units',
      );
    }
    if (value < 0) {
      throw new InvalidMoneyError('NEGATIVE', 'Price must not be negative');
    }
    return assertRange(BigInt(value));
  }

  if (typeof value !== 'string') {
    throw new InvalidMoneyError('INVALID_FORMAT', 'Price must be a string of atomic units');
  }

  const trimmed = value.trim();
  if (trimmed !== value) {
    throw new InvalidMoneyError('INVALID_FORMAT', 'Price must not contain surrounding whitespace');
  }
  if (/^-\d+$/.test(trimmed)) {
    throw new InvalidMoneyError('NEGATIVE', 'Price must not be negative');
  }
  if (!ATOMIC_INTEGER_PATTERN.test(trimmed)) {
    throw new InvalidMoneyError(
      'NOT_INTEGER',
      'Price must be a whole number of atomic units (no decimals, signs or exponents)',
    );
  }

  return assertRange(BigInt(trimmed));
}

/**
 * Serializes a stored price for JSON. `BigInt` is not JSON-serializable, so
 * every response path uses this helper (or {@link jsonSafeReplacer}) instead of
 * passing the raw value to `JSON.stringify`.
 */
export function serializeAtomicAmount(value: bigint | number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new InvalidMoneyError('OUT_OF_RANGE', 'Price is not a safe non-negative integer');
    }
    return value.toString();
  }
  return value.toString();
}

/**
 * Converts a human-facing decimal amount into atomic units, exactly.
 *
 * Used by seeders, admin tooling and tests — never by request handling, which
 * accepts atomic units directly so no rounding can hide a 10x/100x mistake.
 */
export function toAtomicUnits(display: string, currency: Currency): bigint {
  const exponent = CURRENCY_EXPONENT[currency];
  const match = DISPLAY_DECIMAL_PATTERN.exec(display.trim());

  if (!match) {
    throw new InvalidMoneyError('INVALID_FORMAT', `"${display}" is not a decimal amount`);
  }

  const whole = match[1] as string;
  const fraction = match[2] ?? '';

  if (fraction.length > exponent) {
    throw new InvalidMoneyError(
      'TOO_MANY_DECIMALS',
      `${currency} amounts carry at most ${exponent} decimal place(s)`,
    );
  }

  const padded = fraction.padEnd(exponent, '0');
  return assertRange(BigInt(`${whole}${padded}`));
}

/** Converts atomic units back to an exact decimal string (no locale, no rounding). */
export function toDisplayUnits(amount: bigint, currency: Currency): string {
  if (amount < 0n) {
    throw new InvalidMoneyError('NEGATIVE', 'Price must not be negative');
  }

  const exponent = CURRENCY_EXPONENT[currency];
  if (exponent === 0) return amount.toString();

  const digits = amount.toString().padStart(exponent + 1, '0');
  const whole = digits.slice(0, -exponent);
  const fraction = digits.slice(-exponent);
  return `${whole}.${fraction}`;
}

/** `JSON.stringify` replacer that renders bigint as a decimal string. */
export function jsonSafeReplacer(_key: string, value: unknown): unknown {
  return typeof value === 'bigint' ? value.toString() : value;
}

function assertRange(value: bigint): bigint {
  if (value < 0n) {
    throw new InvalidMoneyError('NEGATIVE', 'Price must not be negative');
  }
  if (value > MAX_ATOMIC_UNITS) {
    throw new InvalidMoneyError('OUT_OF_RANGE', 'Price exceeds the supported maximum');
  }
  return value;
}
