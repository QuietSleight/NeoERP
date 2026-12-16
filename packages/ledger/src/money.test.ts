import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { formatINR, parseRupees, toDecimalString } from './money.js';

describe('money', () => {
  it('parses rupee strings into paise', () => {
    expect(parseRupees('1,23,456.5')).toBe(12345650n);
    expect(parseRupees('₹ 10')).toBe(1000n);
    expect(parseRupees('-0.05')).toBe(-5n);
  });

  it('rejects amounts with more than two decimals or junk', () => {
    expect(() => parseRupees('1.005')).toThrow();
    expect(() => parseRupees('abc')).toThrow();
  });

  it('formats with Indian digit grouping', () => {
    expect(formatINR(123456789n)).toBe('12,34,567.89');
    expect(formatINR(100000n)).toBe('1,000.00');
    expect(formatINR(-1234567800n)).toBe('-1,23,45,678.00');
    expect(formatINR(5n)).toBe('0.05');
  });

  it('round-trips any amount through string form', () => {
    fc.assert(
      fc.property(fc.bigInt({ min: -(10n ** 15n), max: 10n ** 15n }), (p) => {
        expect(parseRupees(toDecimalString(p))).toBe(p);
        expect(parseRupees(formatINR(p))).toBe(p);
      }),
    );
  });
});
