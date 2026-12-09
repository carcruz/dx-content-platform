/**
 * First-run tips (decision D34): one welcome strip per role. Hiding one is remembered in
 * a plain preference cookie, so the server leaves the strip out on later visits (no flash,
 * works without JavaScript). The cookie holds no personal data and grants nothing.
 */
export type TipsRole = 'visitor' | 'reader' | 'editor';

export const TIPS_COOKIE = 'kh_tips_hidden';
const ROLES: readonly TipsRole[] = ['visitor', 'reader', 'editor'];

export const isTipsRole = (value: unknown): value is TipsRole =>
  typeof value === 'string' && (ROLES as readonly string[]).includes(value);

/** The roles whose tips are hidden. Unknown values are dropped. */
export function parseHiddenTips(raw: string | undefined): Set<TipsRole> {
  return new Set((raw ?? '').split(',').filter(isTipsRole));
}

/** The cookie value after hiding (or showing again, with `role` null: everything). */
export function nextHiddenTips(current: Set<TipsRole>, role: TipsRole | null): string {
  if (role === null) return '';
  return ROLES.filter((r) => r === role || current.has(r)).join(',');
}

/** One year, path /, Lax: a preference only, readable by the server on every page. */
export function tipsSetCookie(value: string): string {
  const age = value ? 60 * 60 * 24 * 365 : 0;
  return `${TIPS_COOKIE}=${value}; Path=/; Max-Age=${age}; SameSite=Lax; HttpOnly`;
}
