import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KnowledgeSummary, Term } from '@/lib/api/types';
import { buildOverview } from '@/lib/overview';
import { GelOverview } from './GelOverview';

vi.mock('@/lib/content', () => ({ listKnowledge: vi.fn() }));
afterEach(cleanup);

const news: Term = { id: 'n', name: 'News' };
const policy: Term = { id: 'p', name: 'Policy' };
const item = (
  id: string,
  publishedAt: string,
  category: Term,
  accessLevel: KnowledgeSummary['accessLevel'] = 'public',
): KnowledgeSummary => ({
  id,
  title: `Title ${id}`,
  summary: '',
  category,
  contentOwner: 'Team',
  publishedAt,
  updatedAt: publishedAt,
  accessLevel,
  status: 'published',
  featuredImage: null,
});

describe('GelOverview (S14)', () => {
  it('[AC-S14-03] links each lane to its category with a count, and each band to its item', () => {
    render(
      <GelOverview overview={buildOverview([item('a', '2026-03-02', news)], [news, policy])} />,
    );
    expect(screen.getByRole('link', { name: 'News 1 item' })).toHaveAttribute(
      'href',
      '/?category=n',
    );
    expect(screen.getByRole('link', { name: 'Policy 0 items' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Title a, News, March 2026' })).toHaveAttribute(
      'href',
      '/knowledge/a',
    );
    expect(screen.getByText(/^1 item in 1 category, published in March 2026\./)).toBeVisible();
  });

  it('[AC-S14-02] marks signed-in-only bands in name and pattern, and says how many', () => {
    const { container } = render(
      <GelOverview
        overview={buildOverview(
          [item('a', '2026-03-02', news), item('b', '2026-01-10', policy, 'restricted')],
          [news, policy],
        )}
      />,
    );
    const band = screen.getByRole('link', {
      name: 'Title b, Policy, January 2026, signed-in only',
    });
    expect(band).toHaveClass('kh-gel__band--restricted');
    expect(container.querySelectorAll('.kh-gel__band--restricted')).toHaveLength(1);
    expect(
      screen.getByText(/2 items you can read, 1 of them for signed-in users only/),
    ).toBeVisible();
    expect(screen.getByText('Hatched bands are for signed-in users only.')).toBeVisible();
  });

  it('[AC-S14-04] has a table with the same items, newest first', () => {
    render(
      <GelOverview
        overview={buildOverview(
          [item('a', '2026-01-02', news), item('b', '2026-03-10', policy, 'restricted')],
          [news, policy],
        )}
      />,
    );
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(rows.map((r) => r.textContent)).toEqual([
      'March 2026Title b (signed-in only)Policy',
      'January 2026Title aNews',
    ]);
  });

  it('renders nothing when there is nothing to show', () => {
    const { container } = render(<GelOverview overview={buildOverview([], [news])} />);
    expect(container).toBeEmptyDOMElement();
  });
});
