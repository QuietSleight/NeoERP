import { describe, expect, it } from 'vitest';
import { DEFAULT_GROUPS, natureOf } from './groups.js';

describe('default groups', () => {
  it('has Tally’s 28 groups: 15 primary and 13 sub-groups', () => {
    expect(DEFAULT_GROUPS).toHaveLength(28);
    expect(DEFAULT_GROUPS.filter((g) => g.parent === null)).toHaveLength(15);
  });

  it('every sub-group points at an existing group', () => {
    const names = new Set(DEFAULT_GROUPS.map((g) => g.name));
    for (const g of DEFAULT_GROUPS) if (g.parent) expect(names.has(g.parent)).toBe(true);
  });

  it('resolves nature through the parent chain', () => {
    expect(natureOf('Sundry Debtors', DEFAULT_GROUPS)).toBe('asset');
    expect(natureOf('Duties & Taxes', DEFAULT_GROUPS)).toBe('liability');
    expect(natureOf('Sales Accounts', DEFAULT_GROUPS)).toBe('income');
  });
});
