/**
 * Parses compact duration strings used by the auth configuration.
 * Supported suffixes: `s` (seconds), `m` (minutes), `h` (hours).
 * Day-scale values belong to `REFRESH_TTL_DAYS`, not here.
 */
const DURATION_PATTERN = /^(\d{1,4})([smh])$/;

export type DurationUnit = 's' | 'm' | 'h';

const UNIT_SECONDS: Record<DurationUnit, number> = {
  s: 1,
  m: 60,
  h: 3600,
};

/** Returns the duration in seconds, or `null` when the format is invalid. */
export function parseDurationSeconds(value: string): number | null {
  const match = DURATION_PATTERN.exec(value.trim());
  if (!match) return null;

  const amount = Number(match[1]);
  const unit = match[2] as DurationUnit;
  if (!Number.isInteger(amount) || amount <= 0) return null;

  return amount * UNIT_SECONDS[unit];
}

/** Inclusive accepted range for the access-token lifetime. */
export const ACCESS_TTL_MIN_SECONDS = 60;
export const ACCESS_TTL_MAX_SECONDS = 24 * 60 * 60;

export function isAccessTtlInRange(seconds: number | null): seconds is number {
  return seconds !== null && seconds >= ACCESS_TTL_MIN_SECONDS && seconds <= ACCESS_TTL_MAX_SECONDS;
}
