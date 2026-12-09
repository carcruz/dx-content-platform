import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { KnowledgeList, KnowledgeSummary, Term } from '@/lib/api/types';

const listKnowledge = vi.fn<(...args: unknown[]) => Promise<KnowledgeList>>();
vi.mock('@/lib/content', () => ({ listKnowledge: (...args: unknown[]) => listKnowledge(...args) }));

const { buildOverview, loadOverview } = await import('./overview');

const reports: Term = { id: 'r', name: 'Reports' };
const news: Term = { id: 'n', name: 'News' };
const events: Term = { id: 'e', name: 'Events' };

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

describe('[AC-S14-07] overview model', () => {
  it('has a row for every month between the newest and oldest item, newest first', () => {
    const o = buildOverview(
      [item('2026-01-15', reports), item('2026-04-02T10:00:00Z', news)],
      [reports, news],
    );
    expect(o.unit).toBe('month');
    expect(o.rows.map((r) => r.short)).toEqual(['Apr 26', 'Mar 26', 'Feb 26', 'Jan 26']);
    expect(o.rows[0]!.long).toBe('April 2026');
    expect(o.lanes.map((l) => l.bands.map((b) => b.row))).toEqual([[3], [0]]);
  });

  it('keeps a lane for a category with no items, in the order given', () => {
    const o = buildOverview([item('2026-01-15', news)], [reports, news, events]);
    expect(o.lanes.map((l) => [l.category.name, l.bands.length])).toEqual([
      ['Reports', 0],
      ['News', 1],
      ['Events', 0],
    ]);
  });

  it('splits a row between bands that share a lane and month', () => {
    const o = buildOverview(
      [item('2026-03-01', news), item('2026-03-20', news), item('2026-02-01', news)],
      [news],
    );
    expect(o.lanes[0]!.bands.map((b) => [b.row, b.slot, b.slots])).toEqual([
      [0, 0, 2],
      [0, 1, 2],
      [1, 0, 1],
    ]);
  });

  it('counts signed-in-only items and lists every item newest first', () => {
    const o = buildOverview(
      [item('2025-12-01', reports, 'restricted'), item('2026-02-01', news)],
      [reports, news],
    );
    expect(o.total).toBe(2);
    expect(o.restricted).toBe(1);
    expect(o.items.map((b) => b.item.publishedAt)).toEqual(['2026-02-01', '2025-12-01']);
  });

  it('groups by quarter when the items span more than 24 months', () => {
    const o = buildOverview(
      [item('2023-11-10', reports), item('2026-02-01', news)],
      [reports, news],
    );
    expect(o.unit).toBe('quarter');
    expect(o.rows[0]).toEqual({ key: '2026-Q1', short: 'Q1 26', long: 'January to March 2026' });
    expect(o.rows.at(-1)!.short).toBe('Q4 23');
    expect(o.rows).toHaveLength(10);
  });

  it('is empty, with every lane, when there is nothing to show', () => {
    const o = buildOverview([], [reports]);
    expect(o.total).toBe(0);
    expect(o.rows).toEqual([]);
    expect(o.lanes).toHaveLength(1);
  });
});

describe('loadOverview', () => {
  const page = (data: KnowledgeSummary[], p: number, totalPages: number): KnowledgeList => ({
    data,
    meta: { total: totalPages * 50, page: p, pageSize: 50, totalPages },
    links: { self: '', next: null, prev: null },
  });
  beforeEach(() => listKnowledge.mockReset());

  it("asks for published items only, with the user's own auth", async () => {
    listKnowledge.mockResolvedValueOnce(page([item('2026-01-01', news)], 1, 1));
    const auth = { kind: 'anonymous' } as const;
    const o = await loadOverview(auth, [news]);
    expect(listKnowledge).toHaveBeenCalledWith(
      { status: 'published', sort: '-publishedAt', page: 1, pageSize: 50 },
      auth,
    );
    expect(o.total).toBe(1);
    expect(o.truncated).toBe(false);
  });

  it('reads at most four pages and says when it stopped early', async () => {
    for (let p = 1; p <= 4; p++)
      listKnowledge.mockResolvedValueOnce(page([item('2026-01-01', news)], p, 6));
    const o = await loadOverview({ kind: 'anonymous' }, [news]);
    expect(listKnowledge).toHaveBeenCalledTimes(4);
    expect(o.truncated).toBe(true);
  });
});
