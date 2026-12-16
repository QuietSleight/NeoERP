import { CASH_BANK_GROUPS } from './groups.js';
import type { Paise } from './money.js';

export const VOUCHER_TYPES = [
  'Contra',
  'Payment',
  'Receipt',
  'Journal',
  'Sales',
  'Purchase',
  'Credit Note',
  'Debit Note',
] as const;
export type VoucherType = (typeof VOUCHER_TYPES)[number];

export interface Ledger {
  id: string;
  name: string;
  group: string;
  /** Positive = debit opening balance, negative = credit. */
  openingBalance: Paise;
}

/** One ledger entry. Positive amount = debit, negative = credit. */
export interface VoucherLine {
  ledgerId: string;
  amount: Paise;
}

export interface Voucher {
  id: string;
  type: VoucherType;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  number: string;
  narration?: string;
  lines: VoucherLine[];
}

export interface VoucherError {
  code:
    | 'too-few-lines'
    | 'zero-line'
    | 'unbalanced'
    | 'unknown-ledger'
    | 'bad-date'
    | 'contra-non-cash'
    | 'needs-cash-or-bank';
  message: string;
}

const ISO_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/**
 * Check a voucher before posting. Returns every problem found (empty = valid).
 * The database repeats the balance check as a constraint, so a bug here
 * cannot corrupt the books on its own.
 */
export function validateVoucher(
  voucher: Voucher,
  ledgers: ReadonlyMap<string, Ledger>,
): VoucherError[] {
  const errors: VoucherError[] = [];
  if (!ISO_DATE.test(voucher.date) || Number.isNaN(Date.parse(voucher.date))) {
    errors.push({ code: 'bad-date', message: `Invalid date "${voucher.date}"` });
  }
  if (voucher.lines.length < 2) {
    errors.push({ code: 'too-few-lines', message: 'A voucher needs at least two ledger lines' });
  }
  let total = 0n;
  for (const line of voucher.lines) {
    total += line.amount;
    if (line.amount === 0n) {
      errors.push({ code: 'zero-line', message: 'Ledger lines cannot be zero' });
    }
    if (!ledgers.has(line.ledgerId)) {
      errors.push({ code: 'unknown-ledger', message: `Unknown ledger "${line.ledgerId}"` });
    }
  }
  if (total !== 0n) {
    errors.push({
      code: 'unbalanced',
      message: `Debits and credits differ by ${total} paise`,
    });
  }

  const isCashBank = (l: VoucherLine) => {
    const ledger = ledgers.get(l.ledgerId);
    return ledger ? CASH_BANK_GROUPS.has(ledger.group) : false;
  };
  if (voucher.type === 'Contra' && !voucher.lines.every(isCashBank)) {
    errors.push({
      code: 'contra-non-cash',
      message: 'Contra vouchers may only use cash and bank ledgers',
    });
  }
  if (
    (voucher.type === 'Payment' || voucher.type === 'Receipt') &&
    !voucher.lines.some(isCashBank)
  ) {
    errors.push({
      code: 'needs-cash-or-bank',
      message: `${voucher.type} vouchers need a cash or bank ledger`,
    });
  }
  return errors;
}
