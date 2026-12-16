/**
 * Tally's 28 predefined account groups (15 primary, 13 sub-groups).
 * Seeding these by the same names keeps accountants' mental model and lets
 * the Tally export map groups one-to-one.
 */
export type GroupNature = 'asset' | 'liability' | 'income' | 'expense';

export interface AccountGroupSeed {
  name: string;
  parent: string | null;
  nature: GroupNature;
  /** True for Direct / Purchase / Sales groups that feed gross profit. */
  affectsGrossProfit: boolean;
}

const primary = (
  name: string,
  nature: GroupNature,
  affectsGrossProfit = false,
): AccountGroupSeed => ({ name, parent: null, nature, affectsGrossProfit });

const sub = (name: string, parent: string, nature: GroupNature): AccountGroupSeed => ({
  name,
  parent,
  nature,
  affectsGrossProfit: false,
});

export const DEFAULT_GROUPS: readonly AccountGroupSeed[] = [
  primary('Branch / Divisions', 'liability'),
  primary('Capital Account', 'liability'),
  primary('Current Assets', 'asset'),
  primary('Current Liabilities', 'liability'),
  primary('Direct Expenses', 'expense', true),
  primary('Direct Incomes', 'income', true),
  primary('Fixed Assets', 'asset'),
  primary('Indirect Expenses', 'expense'),
  primary('Indirect Incomes', 'income'),
  primary('Investments', 'asset'),
  primary('Loans (Liability)', 'liability'),
  primary('Misc. Expenses (ASSET)', 'asset'),
  primary('Purchase Accounts', 'expense', true),
  primary('Sales Accounts', 'income', true),
  primary('Suspense A/c', 'liability'),
  sub('Bank Accounts', 'Current Assets', 'asset'),
  sub('Bank OD A/c', 'Loans (Liability)', 'liability'),
  sub('Cash-in-Hand', 'Current Assets', 'asset'),
  sub('Deposits (Asset)', 'Current Assets', 'asset'),
  sub('Duties & Taxes', 'Current Liabilities', 'liability'),
  sub('Loans & Advances (Asset)', 'Current Assets', 'asset'),
  sub('Provisions', 'Current Liabilities', 'liability'),
  sub('Reserves & Surplus', 'Capital Account', 'liability'),
  sub('Secured Loans', 'Loans (Liability)', 'liability'),
  sub('Stock-in-Hand', 'Current Assets', 'asset'),
  sub('Sundry Creditors', 'Current Liabilities', 'liability'),
  sub('Sundry Debtors', 'Current Assets', 'asset'),
  sub('Unsecured Loans', 'Loans (Liability)', 'liability'),
];

/** Groups whose ledgers count as cash or bank (used by Contra rules). */
export const CASH_BANK_GROUPS: ReadonlySet<string> = new Set([
  'Cash-in-Hand',
  'Bank Accounts',
  'Bank OD A/c',
]);

/** Walk up the tree to the primary group's nature. */
export function natureOf(groupName: string, groups: readonly AccountGroupSeed[]): GroupNature {
  const byName = new Map(groups.map((g) => [g.name, g]));
  let g = byName.get(groupName);
  const seen = new Set<string>();
  while (g && g.parent) {
    if (seen.has(g.name)) throw new Error(`Cycle in group tree at "${g.name}"`);
    seen.add(g.name);
    g = byName.get(g.parent);
  }
  if (!g) throw new Error(`Unknown group "${groupName}"`);
  return g.nature;
}
