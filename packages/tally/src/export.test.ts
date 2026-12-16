import { describe, expect, it } from 'vitest';
import type { Ledger, Voucher } from '@neoerp/ledger';
import { exportLedgers, exportVouchers } from './export.js';

const opts = { company: 'Raj Demo Pvt Ltd' };

const ledgers: Ledger[] = [
  { id: 'cash', name: 'Cash', group: 'Cash-in-Hand', openingBalance: 5000000n },
  { id: 'capital', name: 'Capital', group: 'Capital Account', openingBalance: -5000000n },
  { id: 'acme', name: 'Acme Traders & Sons', group: 'Sundry Debtors', openingBalance: 0n },
  { id: 'sales', name: 'Sales', group: 'Sales Accounts', openingBalance: 0n },
  { id: 'cgst', name: 'Output CGST', group: 'Duties & Taxes', openingBalance: 0n },
  { id: 'sgst', name: 'Output SGST', group: 'Duties & Taxes', openingBalance: 0n },
];

const sale: Voucher = {
  id: '42',
  type: 'Sales',
  date: '2026-12-16',
  number: 'S/1',
  narration: 'Invoice <draft> for "Acme"',
  lines: [
    { ledgerId: 'acme', amount: 118000n },
    { ledgerId: 'sales', amount: -100000n },
    { ledgerId: 'cgst', amount: -9000n },
    { ledgerId: 'sgst', amount: -9000n },
  ],
};

describe('Tally XML export (golden files)', () => {
  it('exports ledger masters', async () => {
    await expect(exportLedgers(ledgers, opts)).toMatchFileSnapshot('__golden__/ledgers.xml');
  });

  it('exports a GST sales voucher', async () => {
    await expect(
      exportVouchers([{ voucher: sale, action: 'Create' }], ledgers, opts),
    ).toMatchFileSnapshot('__golden__/sales-voucher.xml');
  });

  it('exports alter and delete for a previously sent voucher', async () => {
    const xml = exportVouchers(
      [
        { voucher: { ...sale, narration: 'Corrected' }, action: 'Alter' },
        { voucher: { ...sale, id: '43' }, action: 'Delete' },
      ],
      ledgers,
      opts,
    );
    await expect(xml).toMatchFileSnapshot('__golden__/alter-delete.xml');
  });
});

describe('Tally XML export rules', () => {
  const xml = exportVouchers([{ voucher: sale, action: 'Create' }], ledgers, opts);

  it('writes debits as negative with ISDEEMEDPOSITIVE Yes', () => {
    expect(xml).toMatch(
      /<LEDGERNAME>Acme Traders &amp; Sons<\/LEDGERNAME>\n<ISDEEMEDPOSITIVE>Yes<\/ISDEEMEDPOSITIVE>\n<AMOUNT>-1180.00<\/AMOUNT>/,
    );
  });

  it('escapes special characters', () => {
    expect(xml).toContain('Invoice &lt;draft&gt; for &quot;Acme&quot;');
  });

  it('uses a stable remote id so re-sends alter rather than duplicate', () => {
    expect(xml).toContain('REMOTEID="neoerp-voucher-42"');
  });

  it('refuses vouchers that reference unknown ledgers', () => {
    const bad = { ...sale, lines: [{ ledgerId: 'ghost', amount: 1n }, ...sale.lines] };
    expect(() => exportVouchers([{ voucher: bad, action: 'Create' }], ledgers, opts)).toThrow(
      /ghost/,
    );
  });
});
