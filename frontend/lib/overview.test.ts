import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Auth, KnowledgeList, KnowledgeQuery, KnowledgeSummary, Term } from '@/lib/api/types';

const listKnowledge = vi.fn<(query: KnowledgeQuery, auth: Auth) => Promise<KnowledgeList>>();
vi.mock('@/lib/content', () => ({
  listKnowledge: (query: KnowledgeQuery, auth: Auth) => listKnowledge(query, auth),
}));

const { buildOverview, loadOverview, OVERVIEW_MAX_PAGES } = await import('./overview');

const reports: Term = { id: 'r', name: 'Reports' };
const news: Term = { id: 'n', name: 'News' };
const events: Term = { id: 'e', name: 'Events' };
const NOW = new Date('2026-12-10T12:00:00Z');

let n = 0;
const item = (
  publishedAt: string,
  category: Term,
  accessLevel: KnowledgeSummary['accessLevel'] = 'public',
): KnowledgeSummary => ({
  id: `id-${++n}`,
  title: `Item ${n}`,
  summary: '',
  category,
  contentOwner: 'Team',
  publishedAt,
  updatedAt: publishedAt,
  accessLevel,
  status: 'published',
  featuredImage: null,
});

const counts = (entries: [Term, number, number, KnowledgeSummary | null][]) =>
  new Map(entries.map(([c, total, restricted, newest]) => [c.id, { total, restricted, newest }]));

describe('[AC-S16-07] overview model', () => {
  it('has the 12 months up to the current month, oldest first, empty ones kept', () => {
    const o = buildOverview({
      categories: [news],
      counts: counts([[news, 1, 0, null]]),
      total: 1,
      recent: [],
      monthsComplete: true,
      now: NOW,
    });
    expect(o.months).toHaveLength(12);
    expect(o.months[0]).toEqual({ key: '2026-01', short: 'Jan 26', long: 'January 2026' });
    expect(o.months.at(-1)).toEqual({ key: '2026-12', short: 'Dec 26', long: 'December 2026' });
    expect(o.categories[0]!.months).toEqual(Array(12).fill(0));
  });

  it('buckets recent items by category and month, ignoring those outside the window', () => {
    const recent = [
      item('2026-12-31', news), // after now: not counted in a month yet
      item('2026-12-08', news),
      item('2026-12-01T09:00:00Z', news),
      item('2026-03-15', reports),
      item('2026-01-01', reports),
      item('2025-12-31', reports), // before the window
    ];
    const o = buildOverview({
      categories: [reports, news],
      counts: counts([
        [reports, 3, 0, recent[3]!],
        [news, 3, 0, recent[1]!],
      ]),
      total: 6,
      recent,
      monthsComplete: true,
      now: NOW,
    });
    expect(o.categories[0]!.months).toEqual([1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(o.categories[1]!.months).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]);
    expect(o.categories.map((c) => c.inWindow)).toEqual([2, 2]);
    expect(o.maxMonth).toBe(2);
  });

  it('counts items published in the last 30 days, and names the newest', () => {
    const recent = [item('2026-12-08', news), item('2026-11-11', news), item('2026-11-09', news)];
    const o = buildOverview({
      categories: [news],
      counts: counts([[news, 3, 0, recent[0]!]]),
      total: 3,
      recent,
      monthsComplete: true,
      now: NOW,
    });
    expect(o.lastThirtyDays).toBe(2);
    expect(o.newest).toBe(recent[0]);
  });

  it('keeps every category, in the order given, with counts from the API', () => {
    const newest = item('2026-06-01', news, 'restricted');
    const o = buildOverview({
      categories: [reports, news, events],
      counts: counts([
        [reports, 0, 0, null],
        [news, 7, 3, newest],
      ]),
      total: 7,
      recent: [],
      monthsComplete: true,
      now: NOW,
    });
    expect(o.categories.map((c) => [c.category.name, c.total, c.restricted, c.newest])).toEqual([
      ['Reports', 0, 0, null],
      ['News', 7, 3, newest],
      ['Events', 0, 0, null],
    ]);
    expect(o.total).toBe(7);
    expect(o.restricted).toBe(3);
    expect(o.maxCount).toBe(7);
  });
});

describe('[AC-S16-07] loadOverview', () => {
  const list = (
    data: KnowledgeSummary[],
    total: number,
    page = 1,
    pageSize = 50,
  ): KnowledgeList => ({
    data,
    meta: { total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    links: { self: '', next: null, prev: null },
  });

  /** Answers like the API: per-category and restricted queries, and pages of recent items. */
  function api(opts: {
    perCategory: Record<string, { total: number; restricted: number; newest?: KnowledgeSummary }>;
    pages: KnowledgeSummary[][];
    total: number;
  }) {
    listKnowledge.mockImplementation(async (q) => {
      if (q.category) {
        const c = opts.perCategory[q.category]!;
        if (q.accessLevel === 'restricted') return list([], c.restricted, 1, 1);
        return list(c.newest ? [c.newest] : [], c.total, 1, 1);
      }
      return list(opts.pages[(q.page ?? 1) - 1] ?? [], opts.total, q.page);
    });
  }

  beforeEach(() => {
    listKnowledge.mockReset();
  });

  it('takes counts from meta.total and asks a visitor for no signed-in-only counts', async () => {
    const newest = item('2026-12-01', news);
    api({ perCategory: { n: { total: 9, restricted: 4, newest } }, pages: [[newest]], total: 9 });
    const auth = { kind: 'anonymous' } as const;
    const o = await loadOverview(auth, [news], NOW);
    expect(o.total).toBe(9);
    expect(o.categories[0]).toMatchObject({ total: 9, restricted: 0, newest });
    for (const [query, a] of listKnowledge.mock.calls) {
      expect(query.status).toBe('published');
      expect(query.accessLevel).toBeUndefined();
      expect(a).toBe(auth);
    }
  });

  it('asks a signed-in user for signed-in-only counts per category', async () => {
    api({ perCategory: { n: { total: 9, restricted: 4 } }, pages: [[]], total: 9 });
    const auth = { kind: 'bearer', token: 't' } as const;
    const o = await loadOverview(auth, [news], NOW);
    expect(listKnowledge).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'n', accessLevel: 'restricted', status: 'published' }),
      auth,
    );
    expect(o.restricted).toBe(4);
    expect(o.categories[0]!.restricted).toBe(4);
  });

  it('stops reading pages once the 12-month window is covered', async () => {
    const full = (date: string) => Array.from({ length: 50 }, () => item(date, news));
    api({
      perCategory: { n: { total: 200, restricted: 0 } },
      pages: [full('2026-10-01'), full('2025-11-30'), full('2025-01-01'), full('2024-01-01')],
      total: 200,
    });
    const o = await loadOverview({ kind: 'anonymous' }, [news], NOW);
    const pagesRead = listKnowledge.mock.calls.filter(([q]) => !q.category).map(([q]) => q.page);
    expect(pagesRead).toEqual([1, 2]);
    expect(o.monthsComplete).toBe(true);
    expect(o.categories[0]!.inWindow).toBe(50);
  });

  it(`reads at most ${OVERVIEW_MAX_PAGES} pages and says when the months are incomplete`, async () => {
    const pages = Array.from({ length: 12 }, () =>
      Array.from({ length: 50 }, () => item('2026-11-01', news)),
    );
    api({ perCategory: { n: { total: 600, restricted: 0 } }, pages, total: 600 });
    const o = await loadOverview({ kind: 'anonymous' }, [news], NOW);
    expect(listKnowledge.mock.calls.filter(([q]) => !q.category)).toHaveLength(OVERVIEW_MAX_PAGES);
    expect(o.monthsComplete).toBe(false);
    expect(o.categories[0]!.inWindow).toBe(OVERVIEW_MAX_PAGES * 50);
  });
});
