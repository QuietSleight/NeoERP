import { describe, expect, it } from 'vitest';
import { GLOBAL_SHORTCUTS, SCREEN_SHORTCUTS } from './shortcuts';

describe('shortcut registry', () => {
  it('has no clashing keys within a screen or against global keys', () => {
    for (const [screen, list] of Object.entries(SCREEN_SHORTCUTS)) {
      const keys = [...GLOBAL_SHORTCUTS, ...list].map((s) => s.keys.toLowerCase());
      expect(new Set(keys).size, `clash on ${screen}`).toBe(keys.length);
    }
  });
});
