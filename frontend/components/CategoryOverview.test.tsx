import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KnowledgeSummary, Term } from '@/lib/api/types';
import { buildOverview, type CategoryCount } from '@/lib/overview';
import { CategoryOverview } from './CategoryOverview';

vi.mock('@/lib/content', () => ({ listKnowledge: vi.fn() }));
afterEach(cleanup);

const NOW = new Date('2026-12-10T12:00:00Z');
const news: Term = { id: 'n', name: 'News' };
const policy: Term = { id: 'p', name: 'Policy' };
let n = 0;
const item = (
  publishedAt: string,
  category: Term,
  accessLevel: KnowledgeSummary['accessLevel'] = 'public',
): KnowledgeSummary => ({
  id: `id-${++n}`,
  title: `Title ${n}`,
  summary: '',
  category,
  contentOwner: 'Team',
  publishedAt,
  updatedAt: publishedAt,
  accessLevel,
  status: 'published',
  featuredImage: null,
});

/** An overview whose counts agree with its recent items (as the API's would). */
function overviewOf(recent: KnowledgeSummary[], categories: Term[] = [news, policy]) {
  const counts = new Map<string, CategoryCount>(
    categories.map((c) => {
      const mine = recent.filter((i) => i.category.id === c.id);
      return [
        c.id,
        {
          total: mine.length,
          restricted: mine.filter((i) => i.accessLevel === 'restricted').length,
          newest: mine[0] ?? null,
        },
      ];
    }),
  );
  return buildOverview({
    categories,
    counts,
    recent,
    total: recent.length,
    monthsComplete: true,
    now: NOW,
  });
}

const rowOf = (name: string) =>
  screen.getAllByRole('row').find((r) => within(r).queryByRole('rowheader', { name }))!;

describe('CategoryOverview (S16)', () => {
  it('[AC-S16-03] links each category to its listing and its newest item to the item', () => {
    const a = item('2026-12-02', news);
    render(<CategoryOverview overview={overviewOf([a, item('2026-03-02', news)])} />);
    expect(screen.getByRole('link', { name: 'News' })).toHaveAttribute('href', '/?category=n');
    expect(screen.getByRole('link', { name: 'Policy' })).toHaveAttribute('href', '/?category=p');
    expect(within(rowOf('News')).getByRole('link', { name: a.title })).toHaveAttribute(
      'href',
      `/knowledge/${a.id}`,
    );
    expect(within(rowOf('Policy')).getByText('Nothing yet')).toBeVisible();
    expect(
      screen.getByText(
        /^2 items in 2 categories\. The newest was published on 2 December 2026; 1 in the last 30 days\.$/,
      ),
    ).toBeVisible();
  });

  it('[AC-S16-01] says nothing about signed-in-only content when there is none', () => {
    const { container } = render(
      <CategoryOverview overview={overviewOf([item('2026-12-02', news)])} />,
    );
    expect(container.textContent).not.toMatch(/signed-in/i);
    expect(container.querySelector('.kh-overview__bar-part--restricted')).toBeNull();
  });

  it('[AC-S16-02] hatches signed-in-only items and says how many, per row and in total', () => {
    const { container } = render(
      <CategoryOverview
        overview={overviewOf([
          item('2026-12-02', news),
          item('2026-11-02', policy, 'restricted'),
          item('2026-10-02', policy, 'restricted'),
          item('2026-09-02', policy),
        ])}
      />,
    );
    expect(
      screen.getByText(/^4 items you can read, 2 of them for signed-in users only,/),
    ).toBeVisible();
    expect(within(rowOf('Policy')).getByText('2 signed-in only')).toBeVisible();
    expect(within(rowOf('News')).queryByText(/signed-in only/)).toBeNull();
    expect(container.querySelectorAll('.kh-overview__bar-part--restricted')).toHaveLength(1);
    expect(within(rowOf('Policy')).getByText(/\(signed-in only\)/)).toBeVisible();
  });

  it('[AC-S16-04] is a table whose monthly bars are hidden and named in text', () => {
    render(
      <CategoryOverview
        overview={overviewOf([
          item('2026-12-02', news),
          item('2026-12-01', news),
          item('2026-03-02', news),
        ])}
      />,
    );
    const table = screen.getByRole('table', { name: 'Published items by category' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Category', 'Items', 'Last 12 months January to December 2026', 'Newest']);
    const row = rowOf('News');
    expect(row.querySelector('.kh-overview__strip')).toHaveAttribute('aria-hidden', 'true');
    expect(within(row).getByText('3 in 12 months')).toBeVisible();
    expect(within(row).getByText(/1 in March 2026, 2 in December 2026\./)).toBeInTheDocument();
    expect(within(rowOf('Policy')).getByText(/None in the last 12 months\./)).toBeInTheDocument();
  });

  it('[AC-S16-08] keeps the same rows and month bars with 24 or 300 items', () => {
    const many = (count: number) =>
      Array.from({ length: count }, (_, i) =>
        item(`2026-${pad((i % 12) + 1)}-01`, i % 2 ? news : policy),
      ).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    const shape = (count: number) => {
      const { container } = render(<CategoryOverview overview={overviewOf(many(count))} />);
      const result = [
        container.querySelectorAll('tbody tr').length,
        container.querySelectorAll('.kh-overview__month').length,
        container.querySelectorAll('a').length,
      ];
      cleanup();
      return result;
    };
    expect(shape(300)).toEqual(shape(24));
    expect(shape(24)).toEqual([2, 24, 4]);
  });

  it('says when the monthly figures cover only the newest items', () => {
    const o = { ...overviewOf([item('2026-12-02', news)]), monthsComplete: false };
    render(<CategoryOverview overview={o} />);
    expect(screen.getByText(/Monthly figures cover the newest 500 items\./)).toBeVisible();
  });

  it('renders nothing when there is nothing to show', () => {
    const { container } = render(<CategoryOverview overview={overviewOf([])} />);
    expect(container).toBeEmptyDOMElement();
  });
});

function pad(n: number) {
  return String(n).padStart(2, '0');
}
