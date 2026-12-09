import { describe, expect, it } from 'vitest';
import { isTipsRole, nextHiddenTips, parseHiddenTips, tipsSetCookie } from './tips';

describe('first-run tips preference', () => {
  it('reads the hidden roles and drops anything else', () => {
    expect([...parseHiddenTips('reader,admin,visitor')]).toEqual(['reader', 'visitor']);
    expect(parseHiddenTips(undefined).size).toBe(0);
  });

  it('adds a role once, in a stable order', () => {
    expect(nextHiddenTips(new Set(['editor']), 'visitor')).toBe('visitor,editor');
    expect(nextHiddenTips(new Set(['visitor']), 'visitor')).toBe('visitor');
  });

  it('showing again clears every role', () => {
    expect(nextHiddenTips(new Set(['visitor', 'reader']), null)).toBe('');
  });

  it('sets a year-long Lax cookie, or expires it when empty', () => {
    expect(tipsSetCookie('visitor')).toBe(
      'kh_tips_hidden=visitor; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly',
    );
    expect(tipsSetCookie('')).toContain('Max-Age=0');
  });

  it('knows the three roles only', () => {
    expect(['visitor', 'reader', 'editor'].every(isTipsRole)).toBe(true);
    expect(isTipsRole('admin')).toBe(false);
  });
});
