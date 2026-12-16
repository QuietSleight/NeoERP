import type { VoucherType } from '@neoerp/ledger';

/**
 * Single registry of keyboard shortcuts. The button bar renders from here and
 * a unit test checks that no two shortcuts on the same screen collide.
 */
export interface Shortcut {
  keys: string;
  label: string;
}

export const VOUCHER_KEYS: { key: string; type: VoucherType }[] = [
  { key: 'F4', type: 'Contra' },
  { key: 'F5', type: 'Payment' },
  { key: 'F6', type: 'Receipt' },
  { key: 'F7', type: 'Journal' },
  { key: 'F8', type: 'Sales' },
  { key: 'F9', type: 'Purchase' },
  { key: 'F10', type: 'Credit Note' },
  { key: 'Ctrl+F10', type: 'Debit Note' },
];

export const GLOBAL_SHORTCUTS: Shortcut[] = [
  { keys: 'Ctrl+K', label: 'Search anything' },
  { keys: 'Esc', label: 'Back' },
  { keys: 'Alt+G', label: 'Go to Gateway' },
];

export const SCREEN_SHORTCUTS: Record<string, Shortcut[]> = {
  gateway: [
    { keys: 'C', label: 'Create ledger' },
    { keys: 'V', label: 'Vouchers' },
    { keys: 'D', label: 'Day Book' },
    { keys: 'T', label: 'Trial Balance' },
    { keys: 'L', label: 'List of ledgers' },
    { keys: 'E', label: 'Export to Tally' },
  ],
  'voucher-entry': [
    ...VOUCHER_KEYS.map((v) => ({ keys: v.key, label: v.type })),
    { keys: 'Ctrl+A', label: 'Accept (save)' },
    { keys: 'Alt+C', label: 'Create ledger' },
  ],
  report: [
    { keys: '↑ ↓', label: 'Move' },
    { keys: 'Enter', label: 'Drill down' },
    { keys: '/', label: 'Filter' },
  ],
};

/** Match a KeyboardEvent against a binding like "Ctrl+F10" or "F8" or "C". */
export function matches(e: KeyboardEvent | React.KeyboardEvent, binding: string): boolean {
  const parts = binding.split('+');
  const key = parts.pop()!;
  const want = {
    ctrl: parts.includes('Ctrl'),
    alt: parts.includes('Alt'),
    shift: parts.includes('Shift'),
  };
  if ((e.ctrlKey || e.metaKey) !== want.ctrl || e.altKey !== want.alt) return false;
  if (want.shift && !e.shiftKey) return false;
  return e.key.toLowerCase() === key.toLowerCase() || e.code === `Key${key.toUpperCase()}`;
}
