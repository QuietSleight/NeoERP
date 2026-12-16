import type { Paise } from './money.js';
import type { Ledger, Voucher } from './voucher.js';

export interface TrialBalanceRow {
  ledgerId: string;
  name: string;
  group: string;
  debit: Paise;
  credit: Paise;
}

export interface TrialBalance {
  rows: TrialBalanceRow[];
  totalDebit: Paise;
  totalCredit: Paise;
}

/** Closing balance per ledger: opening + every voucher line up to and including `upTo`. */
export function closingBalances(
  ledgers: readonly Ledger[],
  vouchers: readonly Voucher[],
  upTo?: string,
): Map<string, Paise> {
  const balances = new Map<string, Paise>(ledgers.map((l) => [l.id, l.openingBalance]));
  for (const v of vouchers) {
    if (upTo && v.date > upTo) continue;
    for (const line of v.lines) {
      balances.set(line.ledgerId, (balances.get(line.ledgerId) ?? 0n) + line.amount);
    }
  }
  return balances;
}

export function trialBalance(
  ledgers: readonly Ledger[],
  vouchers: readonly Voucher[],
  upTo?: string,
): TrialBalance {
  const balances = closingBalances(ledgers, vouchers, upTo);
  const rows: TrialBalanceRow[] = [];
  let totalDebit = 0n;
  let totalCredit = 0n;
  for (const l of ledgers) {
    const bal = balances.get(l.id) ?? 0n;
    if (bal === 0n) continue;
    const debit = bal > 0n ? bal : 0n;
    const credit = bal < 0n ? -bal : 0n;
    totalDebit += debit;
    totalCredit += credit;
    rows.push({ ledgerId: l.id, name: l.name, group: l.group, debit, credit });
  }
  rows.sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
  return { rows, totalDebit, totalCredit };
}
