import { formatINR, parseRupees } from '@neoerp/ledger';

/** "1234.50" -> "1,234.50"; blank for zero when `blankZero`. */
export function inr(amount: string | bigint, blankZero = false): string {
  const p = typeof amount === 'bigint' ? amount : parseRupees(amount);
  if (blankZero && p === 0n) return '';
  return formatINR(p);
}

/** Balance with Dr / Cr suffix, Tally style. */
export function drCr(paise: bigint): string {
  if (paise === 0n) return '0.00';
  return `${formatINR(paise < 0n ? -paise : paise)} ${paise > 0n ? 'Dr' : 'Cr'}`;
}

export function safeParse(value: string): bigint | null {
  if (!value.trim()) return 0n;
  try {
    return parseRupees(value);
  } catch {
    return null;
  }
}
