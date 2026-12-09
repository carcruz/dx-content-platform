import type { KnowledgeQuery } from '@/lib/api/types';

/** The editor dashboard's filters (S10 stretch). State lives in the URL, like the listing. */
export type Show = 'all' | 'draft' | 'published' | 'restricted';

export interface DashboardState {
  show: Show;
  q?: string;
  page: number;
  /** Set when `q` was given but is too short to search (the API needs 2 to 100 characters). */
  qError?: string;
}

export const SHOW_LABELS: Record<Show, string> = {
  all: 'All',
  draft: 'Drafts',
  published: 'Published',
  restricted: 'Signed-in only',
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseDashboardParams(
  params: Record<string, string | string[] | undefined>,
): DashboardState {
  const rawShow = first(params.show);
  const show: Show = rawShow && rawShow in SHOW_LABELS ? (rawShow as Show) : 'all';
  const rawPage = Number(first(params.page));
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const q = first(params.q)?.trim() || undefined;
  if (q && (q.length < 2 || q.length > 100))
    return { show, page: 1, qError: 'Enter a keyword of at least 2 characters (and at most 100).' };
  return { show, q, page };
}

/** The API query for one filter: every state of the item, drafts included. */
export function dashboardQuery(show: Show, q?: string): KnowledgeQuery {
  const query: KnowledgeQuery = { status: 'any', sort: '-updatedAt', q };
  if (show === 'draft' || show === 'published') query.status = show;
  if (show === 'restricted') query.accessLevel = 'restricted';
  return query;
}

export function dashboardHref(state: { show?: Show; q?: string; page?: number }): string {
  const p = new URLSearchParams();
  if (state.show && state.show !== 'all') p.set('show', state.show);
  if (state.q) p.set('q', state.q);
  if (state.page && state.page > 1) p.set('page', String(state.page));
  const qs = p.toString();
  return qs ? `/editor?${qs}` : '/editor';
}
