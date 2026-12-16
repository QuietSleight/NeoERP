import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { trialBalance } from './reports.js';
import { validateVoucher, type Voucher } from './voucher.js';
import { ledgerMap, ledgers } from './fixtures.test-helpers.js';

const sale: Voucher = {
  id: 'v1',
  type: 'Sales',
  date: '2026-12-16',
  number: 'S/1',
  lines: [
    { ledgerId: 'acme', amount: 118000n },
    { ledgerId: 'sales', amount: -100000n },
    { ledgerId: 'cgst', amount: -9000n },
    { ledgerId: 'sgst', amount: -9000n },
  ],
};

const codes = (v: Voucher) => validateVoucher(v, ledgerMap).map((e) => e.code);

describe('validateVoucher', () => {
  it('accepts a balanced GST sales voucher', () => {
    expect(codes(sale)).toEqual([]);
  });

  it('rejects unbalanced vouchers', () => {
    expect(codes({ ...sale, lines: sale.lines.slice(0, 3) })).toContain('unbalanced');
  });

  it('rejects unknown ledgers, zero lines, bad dates and single lines', () => {
    expect(codes({ ...sale, lines: [{ ledgerId: 'nope', amount: 0n }] })).toEqual(
      expect.arrayContaining(['too-few-lines', 'zero-line', 'unknown-ledger']),
    );
    expect(codes({ ...sale, date: '2026-02-30x' })).toContain('bad-date');
  });

  it('allows only cash and bank in Contra', () => {
    const contra: Voucher = {
      ...sale,
      type: 'Contra',
      lines: [
        { ledgerId: 'hdfc', amount: 1000n },
        { ledgerId: 'cash', amount: -1000n },
      ],
    };
    expect(codes(contra)).toEqual([]);
    expect(
      codes({ ...contra, lines: [contra.lines[0]!, { ledgerId: 'rent', amount: -1000n }] }),
    ).toContain('contra-non-cash');
  });

  it('requires cash or bank in Payment and Receipt', () => {
    const payment: Voucher = {
      ...sale,
      type: 'Payment',
      lines: [
        { ledgerId: 'rent', amount: 2500000n },
        { ledgerId: 'acme', amount: -2500000n },
      ],
    };
    expect(codes(payment)).toContain('needs-cash-or-bank');
  });
});

let seq = 0;

/** Random balanced voucher across the fixture ledgers. */
const balancedVoucher = fc
  .tuple(
    fc.array(
      fc.record({
        ledgerId: fc.constantFrom(...ledgers.map((l) => l.id)),
        amount: fc.bigInt({ min: 1n, max: 10n ** 12n }),
      }),
      { minLength: 1, maxLength: 6 },
    ),
    fc.constantFrom(...ledgers.map((l) => l.id)),
    fc.integer({ min: 1, max: 28 }),
  )
  .map(([debits, creditLedger, day]): Voucher => {
    const i = seq++;
    const total = debits.reduce((s, d) => s + d.amount, 0n);
    return {
      id: `r${i}`,
      type: 'Journal',
      date: `2026-11-${String(day).padStart(2, '0')}`,
      number: `J/${i}`,
      lines: [...debits, { ledgerId: creditLedger, amount: -total }],
    };
  });

describe('ledger invariants (property-based)', () => {
  it('every balanced journal validates and the trial balance always agrees', () => {
    fc.assert(
      fc.property(fc.array(balancedVoucher, { maxLength: 40 }), (vouchers) => {
        for (const v of vouchers) {
          expect(validateVoucher(v, ledgerMap).map((e) => e.code)).not.toContain('unbalanced');
        }
        const tb = trialBalance(ledgers, vouchers);
        expect(tb.totalDebit).toBe(tb.totalCredit);
      }),
      { numRuns: 300 },
    );
  });

  it('any voucher that does not sum to zero is rejected', () => {
    fc.assert(
      fc.property(balancedVoucher, fc.bigInt({ min: 1n, max: 10n ** 6n }), (v, skew) => {
        const broken = { ...v, lines: [...v.lines, { ledgerId: 'cash', amount: skew }] };
        expect(validateVoucher(broken, ledgerMap).map((e) => e.code)).toContain('unbalanced');
      }),
    );
  });
});
