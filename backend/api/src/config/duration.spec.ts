import {
  ACCESS_TTL_MAX_SECONDS,
  ACCESS_TTL_MIN_SECONDS,
  isAccessTtlInRange,
  parseDurationSeconds,
} from './duration';

describe('parseDurationSeconds', () => {
  it.each([
    ['60s', 60],
    ['15m', 900],
    ['1h', 3600],
    ['24h', 86400],
    [' 30m ', 1800],
  ])('parses %s to %i seconds', (input, expected) => {
    expect(parseDurationSeconds(input)).toBe(expected);
  });

  it.each(['', '15', 'm15', '15d', '0m', '-5m', '1.5h', '15mm', 'abc', '10000h'])(
    'rejects invalid value %p',
    (input) => {
      expect(parseDurationSeconds(input)).toBeNull();
    },
  );
});

describe('isAccessTtlInRange', () => {
  it('accepts values inside the allowed window', () => {
    expect(isAccessTtlInRange(ACCESS_TTL_MIN_SECONDS)).toBe(true);
    expect(isAccessTtlInRange(900)).toBe(true);
    expect(isAccessTtlInRange(ACCESS_TTL_MAX_SECONDS)).toBe(true);
  });

  it('rejects values outside the allowed window and nulls', () => {
    expect(isAccessTtlInRange(59)).toBe(false);
    expect(isAccessTtlInRange(ACCESS_TTL_MAX_SECONDS + 1)).toBe(false);
    expect(isAccessTtlInRange(null)).toBe(false);
  });
});
