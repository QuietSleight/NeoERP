import { describe, expect, it } from 'vitest';
import { withBalancingLine, type Row } from './VoucherEntry';

const row = (key: number, ledgerId: string | null, dr = '', cr = ''): Row => ({
  key,
  ledgerId,
  dr,
  cr,
});

describe('withBalancingLine', () => {
  it('pre-fills the next empty line with the balancing credit', () => {
    const out = withBalancingLine([row(1, 'acme', '1180'), row(2, null)]);
    expect(out).toHaveLength(2);
    expect(out[1]).toMatchObject({ ledgerId: null, dr: '', cr: '1,180.00' });
  });

  it('adds a spare line when every line has a ledger and it is still out of balance', () => {
    const out = withBalancingLine([row(1, 'acme', '1180'), row(2, 'sales', '', '1000')]);
    expect(out).toHaveLength(3);
    expect(out[2]).toMatchObject({ ledgerId: null, cr: '180.00' });
  });

  it('clears the spare amount once the voucher balances', () => {
    const out = withBalancingLine([
      row(1, 'a', '100'),
      row(2, 'b', '', '100'),
      row(3, null, '', '5.00'),
    ]);
    expect(out[2]).toMatchObject({ dr: '', cr: '' });
  });

  it('leaves an untouched blank voucher alone', () => {
    const rows = [row(1, null), row(2, null)];
    expect(withBalancingLine(rows)).toBe(rows);
  });
});
