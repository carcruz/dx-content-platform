// The home-page overview (spec S16, decision D40): one row per category with its count, its
// activity over the last 12 months and its newest item. Every number is what listKnowledge
// returned for this user, so it can never count an item the API withheld (signed-in-only
// items for visitors, drafts for everyone). Its size does not depend on how many items exist.
import type { Auth, KnowledgeList, KnowledgeSummary, Term } from '@/lib/api/types';
import { listKnowledge } from '@/lib/content';

/** Months in the activity strip, ending with the current month. */
export const OVERVIEW_MONTHS = 12;
/** Pages of 50 read for the strip; past this the summary says the months are incomplete. */
export const OVERVIEW_MAX_PAGES = 10;
const PAGE_SIZE = 50;
/** The most items the strip reads: the summary names it when the window holds more. */
export const OVERVIEW_MAX_ITEMS = OVERVIEW_MAX_PAGES * PAGE_SIZE;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface OverviewMonth {
  /** Sortable key, "2026-03". */
  key: string;
  /** Short label, "Mar 26". */
  short: string;
  /** Full label, "March 2026". */
  long: string;
}

export interface CategoryCount {
  total: number;
  restricted: number;
  newest: KnowledgeSummary | null;
}

export interface CategoryStat extends CategoryCount {
  category: Term;
  /** Items per month, oldest month first, one entry per OverviewMonth. */
  months: number[];
  /** Items in the 12-month window (the sum of months). */
  inWindow: number;
}

export interface Overview {
  categories: CategoryStat[];
  /** Oldest first, the current month last. */
  months: OverviewMonth[];
  total: number;
  restricted: number;
  newest: KnowledgeSummary | null;
  lastThirtyDays: number;
  /** Largest category count and largest month cell: the shared scales of the bars. */
  maxCount: number;
  maxMonth: number;
  /** False when the window held more items than the overview read. */
  monthsComplete: boolean;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const pad = (n: number) => String(n).padStart(2, '0');
const toDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
/** Months since year 0 (UTC), so months can be counted by subtraction. */
const monthIndex = (d: Date) => d.getUTCFullYear() * 12 + d.getUTCMonth();

function month(index: number): OverviewMonth {
  const y = Math.floor(index / 12);
  const m = index % 12;
  return {
    key: `${y}-${pad(m + 1)}`,
    short: `${MONTHS[m]!.slice(0, 3)} ${pad(y % 100)}`,
    long: `${MONTHS[m]} ${y}`,
  };
}

/** "2026-01-01": the first day of the window, comparable with publishedAt as a string. */
export function windowStart(now: Date): string {
  return `${month(monthIndex(now) - OVERVIEW_MONTHS + 1).key}-01`;
}

export interface OverviewInput {
  categories: Term[];
  counts: Map<string, CategoryCount>;
  /** Published items the user can read, newest first, covering the window if complete. */
  recent: KnowledgeSummary[];
  total: number;
  monthsComplete: boolean;
  now: Date;
}

export function buildOverview(input: OverviewInput): Overview {
  const { categories, counts, recent, total, monthsComplete, now } = input;
  const last = monthIndex(now);
  const first = last - OVERVIEW_MONTHS + 1;
  const months = Array.from({ length: OVERVIEW_MONTHS }, (_, i) => month(first + i));

  const stats: CategoryStat[] = categories.map((category) => ({
    category,
    ...(counts.get(category.id) ?? { total: 0, restricted: 0, newest: null }),
    months: Array<number>(OVERVIEW_MONTHS).fill(0),
    inWindow: 0,
  }));
  const byId = new Map(stats.map((s) => [s.category.id, s]));

  let lastThirtyDays = 0;
  for (const item of recent) {
    const date = toDate(item.publishedAt);
    if (date > now) continue;
    if (now.getTime() - date.getTime() <= 30 * DAY_MS) lastThirtyDays++;
    const stat = byId.get(item.category.id);
    const slot = monthIndex(date) - first;
    if (stat && slot >= 0) {
      stat.months[slot]!++;
      stat.inWindow++;
    }
  }

  return {
    categories: stats,
    months,
    total,
    restricted: stats.reduce((sum, s) => sum + s.restricted, 0),
    newest: recent.find((i) => toDate(i.publishedAt) <= now) ?? recent[0] ?? null,
    lastThirtyDays,
    maxCount: Math.max(0, ...stats.map((s) => s.total)),
    maxMonth: Math.max(0, ...stats.flatMap((s) => s.months)),
    monthsComplete,
  };
}

/**
 * Asks the API, as this user, for everything the overview shows: the total, each category's
 * count and newest item, signed-in-only counts (signed-in users only), and the newest items
 * until the 12-month window is covered. The requests run in parallel.
 */
export async function loadOverview(
  auth: Auth,
  categories: Term[],
  now: Date = new Date(),
): Promise<Overview> {
  const signedIn = auth.kind !== 'anonymous';
  const published = { status: 'published', sort: '-publishedAt' } as const;

  const perCategory = Promise.all(
    categories.map(async (c): Promise<[string, CategoryCount]> => {
      const [list, restricted] = await Promise.all([
        listKnowledge({ ...published, category: c.id, page: 1, pageSize: 1 }, auth),
        signedIn
          ? listKnowledge(
              { ...published, category: c.id, accessLevel: 'restricted', page: 1, pageSize: 1 },
              auth,
            ).then((l) => l.meta.total)
          : 0,
      ]);
      return [c.id, { total: list.meta.total, restricted, newest: list.data[0] ?? null }];
    }),
  );

  const readRecent = async () => {
    const start = windowStart(now);
    const recent: KnowledgeSummary[] = [];
    let list: KnowledgeList;
    let page = 1;
    for (;;) {
      list = await listKnowledge({ ...published, page, pageSize: PAGE_SIZE }, auth);
      recent.push(...list.data);
      const oldest = list.data.at(-1);
      const more =
        page < list.meta.totalPages && oldest !== undefined && oldest.publishedAt >= start;
      if (!more) return { recent, total: list.meta.total, complete: true };
      if (page >= OVERVIEW_MAX_PAGES) return { recent, total: list.meta.total, complete: false };
      page++;
    }
  };

  const [entries, { recent, total, complete }] = await Promise.all([perCategory, readRecent()]);
  return buildOverview({
    categories,
    counts: new Map(entries),
    recent,
    total,
    monthsComplete: complete,
    now,
  });
}
