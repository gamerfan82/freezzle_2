import {
  CURRENCY_EXPONENT,
  InvalidMoneyError,
  MAX_ATOMIC_UNITS,
  jsonSafeReplacer,
  parseAtomicAmount,
  serializeAtomicAmount,
  toAtomicUnits,
  toDisplayUnits,
} from './money';

describe('money — currency contract', () => {
  it('defines one exponent per supported currency', () => {
    expect(CURRENCY_EXPONENT).toEqual({ IRR: 0, TOMAN: 0, USD: 2, AED: 2 });
  });

  it('stores toman and rial as whole units', () => {
    expect(toAtomicUnits('12500000', 'TOMAN')).toBe(12_500_000n);
    expect(toAtomicUnits('12500000', 'IRR')).toBe(12_500_000n);
    // Same integer, different meaning: the currency column carries the semantics.
    expect(toDisplayUnits(12_500_000n, 'TOMAN')).toBe('12500000');
    expect(toDisplayUnits(12_500_000n, 'IRR')).toBe('12500000');
  });

  it('stores usd as cents and aed as fils', () => {
    expect(toAtomicUnits('1250.00', 'USD')).toBe(125_000n);
    expect(toAtomicUnits('1.5', 'USD')).toBe(150n);
    expect(toAtomicUnits('0.07', 'AED')).toBe(7n);
    expect(toDisplayUnits(125_000n, 'USD')).toBe('1250.00');
    expect(toDisplayUnits(7n, 'AED')).toBe('0.07');
  });

  it('round-trips without loss', () => {
    for (const [display, currency] of [
      ['0', 'TOMAN'],
      ['999999999', 'IRR'],
      ['1234.56', 'USD'],
      ['0.01', 'AED'],
    ] as const) {
      expect(toDisplayUnits(toAtomicUnits(display, currency), currency)).toBe(display);
    }
  });

  it('never rounds fractional input', () => {
    expect(() => toAtomicUnits('12.555', 'USD')).toThrow(InvalidMoneyError);
    expect(() => toAtomicUnits('12.5', 'TOMAN')).toThrow(InvalidMoneyError);
    expect(() => toAtomicUnits('1e3', 'USD')).toThrow(InvalidMoneyError);
  });
});

describe('money — atomic unit input', () => {
  it('accepts canonical non-negative integers', () => {
    expect(parseAtomicAmount('0')).toBe(0n);
    expect(parseAtomicAmount('150')).toBe(150n);
    expect(parseAtomicAmount(150)).toBe(150n);
    expect(parseAtomicAmount(MAX_ATOMIC_UNITS)).toBe(MAX_ATOMIC_UNITS);
  });

  it.each([
    ['decimal string', '1.5'],
    ['negative', '-1'],
    ['leading zero', '007'],
    ['whitespace', ' 5 '],
    ['exponent', '1e6'],
    ['empty', ''],
    ['null', null],
    ['undefined', undefined],
    ['float number', 1.5],
    ['NaN', Number.NaN],
  ])('rejects %s', (_label, value) => {
    expect(() => parseAtomicAmount(value)).toThrow(InvalidMoneyError);
  });

  it('rejects values above the supported maximum', () => {
    expect(() => parseAtomicAmount((MAX_ATOMIC_UNITS + 1n).toString())).toThrow(InvalidMoneyError);
  });
});

describe('money — serialization', () => {
  it('serializes bigint prices as decimal strings', () => {
    expect(serializeAtomicAmount(125_000n)).toBe('125000');
    expect(serializeAtomicAmount(0n)).toBe('0');
    expect(serializeAtomicAmount(null)).toBeNull();
    expect(serializeAtomicAmount(undefined)).toBeNull();
  });

  it('keeps JSON.stringify working with bigint values', () => {
    const payload = { amount: 12_500_000n, currency: 'TOMAN' };

    // Raw bigint is a TypeError, which is why every response path uses either
    // serializeAtomicAmount or the shared replacer.
    expect(() => JSON.stringify(payload)).toThrow(TypeError);

    expect(JSON.stringify(payload, jsonSafeReplacer)).toBe(
      '{"amount":"12500000","currency":"TOMAN"}',
    );
    expect(JSON.stringify({ amount: serializeAtomicAmount(12_500_000n) })).toBe(
      '{"amount":"12500000"}',
    );
  });

  it('preserves the exact integer through JSON round-trip', () => {
    const raw = 9_007_199_254_740_993n; // beyond Number.MAX_SAFE_INTEGER

    const json = JSON.stringify({ amount: serializeAtomicAmount(raw) }, jsonSafeReplacer);
    const parsed = JSON.parse(json) as { amount: string };

    expect(BigInt(parsed.amount)).toBe(raw);
  });
});
