// The home-page overview (spec S14, decision D37): every item the current user can read,
// laid out as gel lanes (one per category) with bands at each item's publish month.
// Built only from what listKnowledge returned for this user, so it can never show or count
// an item the API withheld (signed-in-only items for visitors, drafts for everyone).
import type { Auth, KnowledgeSummary, Term } from '@/lib/api/types';
import { listKnowledge } from '@/lib/content';

/** Pages of 50 read for the overview; past this the overview says it shows the newest. */
export const OVERVIEW_MAX_PAGES = 4;
const PAGE_SIZE = 50;
/** Beyond this many months the rows become quarters, so the chart stays readable. */
const MAX_MONTH_ROWS = 24;

export interface OverviewRow {
  /** Sortable key, "2026-03" or "2026-Q1". */
  key: string;
  /** Short label for the ladder, "Mar 26" or "Q1 26". */
  short: string;
  /** Full label for names and the table, "March 2026" or "January to March 2026". */
  long: string;
}

export interface OverviewBand {
  item: KnowledgeSummary;
  /** Index into rows (0 = newest, the top of the gel). */
  row: number;
  /** Position among the bands sharing this lane and row (0-based), and how many share it. */
  slot: number;
  slots: number;
}

export interface OverviewLane {
  category: Term;
  bands: OverviewBand[];
}

export interface Overview {
  /** Newest first: row 0 is the top of the gel. */
  rows: OverviewRow[];
  lanes: OverviewLane[];
  /** Every item drawn, newest first (the table equivalent). */
  items: OverviewBand[];
  unit: 'month' | 'quarter';
  total: number;
  restricted: number;
  /** True when the API had more items than the overview read. */
  truncated: boolean;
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

/** Year and 0-based month of an ISO date, in UTC (as FormattedDate shows it). */
function yearMonth(iso: string): { y: number; m: number } {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
}

const pad = (n: number) => String(n).padStart(2, '0');
const yy = (y: number) => pad(y % 100);

function monthRow(y: number, m: number): OverviewRow {
  return {
    key: `${y}-${pad(m + 1)}`,
    short: `${MONTHS[m]!.slice(0, 3)} ${yy(y)}`,
    long: `${MONTHS[m]} ${y}`,
  };
}

function quarterRow(y: number, q: number): OverviewRow {
  return {
    key: `${y}-Q${q + 1}`,
    short: `Q${q + 1} ${yy(y)}`,
    long: `${MONTHS[q * 3]} to ${MONTHS[q * 3 + 2]} ${y}`,
  };
}

/**
 * Lays out items (any order) into rows and lanes. Every month (or quarter) between the
 * oldest and newest item gets a row, empty or not, so distance on the gel means time.
 * Every category gets a lane, empty or not, in the order given.
 */
export function buildOverview(
  items: KnowledgeSummary[],
  categories: Term[],
  truncated = false,
): Overview {
  const sorted = [...items].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const lanes: OverviewLane[] = categories.map((category) => ({ category, bands: [] }));
  const empty = { rows: [], lanes, items: [], total: 0, restricted: 0, truncated };
  if (sorted.length === 0) return { ...empty, unit: 'month' };

  const newest = yearMonth(sorted[0]!.publishedAt);
  const oldest = yearMonth(sorted[sorted.length - 1]!.publishedAt);
  const span = (newest.y - oldest.y) * 12 + (newest.m - oldest.m) + 1;
  const unit = span > MAX_MONTH_ROWS ? 'quarter' : 'month';

  // Rows from newest down to oldest; index = distance from the newest period.
  const rows: OverviewRow[] = [];
  const rowOf = (iso: string): number => {
    const { y, m } = yearMonth(iso);
    return unit === 'month'
      ? (newest.y - y) * 12 + (newest.m - m)
      : (newest.y - y) * 4 + (Math.floor(newest.m / 3) - Math.floor(m / 3));
  };
  const rowCount = rowOf(sorted[sorted.length - 1]!.publishedAt) + 1;
  for (let i = 0; i < rowCount; i++) {
    if (unit === 'month') {
      const n = newest.y * 12 + newest.m - i;
      rows.push(monthRow(Math.floor(n / 12), n % 12));
    } else {
      const n = newest.y * 4 + Math.floor(newest.m / 3) - i;
      rows.push(quarterRow(Math.floor(n / 4), n % 4));
    }
  }

  const laneById = new Map(lanes.map((l) => [l.category.id, l]));
  const all: OverviewBand[] = [];
  for (const item of sorted) {
    const band: OverviewBand = { item, row: rowOf(item.publishedAt), slot: 0, slots: 1 };
    all.push(band);
    // An item in a category the list does not know still appears in the table.
    laneById.get(item.category.id)?.bands.push(band);
  }
  // Bands sharing a lane and row split the row between them.
  for (const lane of lanes) {
    const byRow = new Map<number, OverviewBand[]>();
    for (const b of lane.bands) byRow.set(b.row, [...(byRow.get(b.row) ?? []), b]);
    for (const group of byRow.values())
      group.forEach((b, i) => Object.assign(b, { slot: i, slots: group.length }));
  }

  return {
    rows,
    lanes,
    items: all,
    unit,
    total: all.length,
    restricted: all.filter((b) => b.item.accessLevel === 'restricted').length,
    truncated,
  };
}

/** Reads the published items this user can see, newest first, up to OVERVIEW_MAX_PAGES. */
export async function loadOverview(auth: Auth, categories: Term[]): Promise<Overview> {
  const items: KnowledgeSummary[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const list = await listKnowledge(
      { status: 'published', sort: '-publishedAt', page, pageSize: PAGE_SIZE },
      auth,
    );
    items.push(...list.data);
    totalPages = list.meta.totalPages;
    page++;
  } while (page <= totalPages && page <= OVERVIEW_MAX_PAGES);
  return buildOverview(items, categories, totalPages > OVERVIEW_MAX_PAGES);
}
