import type { Ledger } from './voucher.js';

export const ledgers: Ledger[] = [
  { id: 'cash', name: 'Cash', group: 'Cash-in-Hand', openingBalance: 5000000n },
  { id: 'hdfc', name: 'HDFC Bank', group: 'Bank Accounts', openingBalance: 0n },
  { id: 'capital', name: 'Capital', group: 'Capital Account', openingBalance: -5000000n },
  { id: 'acme', name: 'Acme Traders', group: 'Sundry Debtors', openingBalance: 0n },
  { id: 'sales', name: 'Sales', group: 'Sales Accounts', openingBalance: 0n },
  { id: 'cgst', name: 'Output CGST', group: 'Duties & Taxes', openingBalance: 0n },
  { id: 'sgst', name: 'Output SGST', group: 'Duties & Taxes', openingBalance: 0n },
  { id: 'rent', name: 'Rent', group: 'Indirect Expenses', openingBalance: 0n },
];

export const ledgerMap = new Map(ledgers.map((l) => [l.id, l]));
