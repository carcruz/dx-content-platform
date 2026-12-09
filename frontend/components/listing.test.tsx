import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { KnowledgeSummary } from '@/lib/api/types';
import { EmptyState } from './EmptyState';
import { KnowledgeCard } from './KnowledgeCard';
import { listingHref, parseListingParams } from './listing-url';
import { Pagination, pageWindow } from './Pagination';
import { ResultCount } from './ResultCount';
import { StatusBadges } from './StatusBadges';

afterEach(cleanup);

const item: KnowledgeSummary = {
  id: '9f4e84d5-abc3-5627-abdb-93035867dbcb',
  title: 'Reference genome assemblies: what changed this year',
  summary: 'An overview of the improvements to reference assemblies.',
  category: { id: '8f9b0b1b-b5ea-5ce1-a197-367cdb8378d7', name: 'Research' },
  contentOwner: 'Data Services Team',
  publishedAt: '2026-03-12',
  updatedAt: '2026-03-12T09:30:00Z',
  accessLevel: 'public',
  status: 'published',
  featuredImage: { url: '/img.png', alt: 'Genome illustration', width: 1200, height: 630 },
};

describe('listing URL state', () => {
  it('normalises search params', () => {
    expect(parseListingParams({ q: '  genome ', category: '', page: '2' })).toEqual({
      q: 'genome',
      category: undefined,
      page: 2,
    });
    expect(parseListingParams({ page: 'abc' }).page).toBe(1);
    expect(parseListingParams({ page: '0' }).page).toBe(1);
    expect(parseListingParams({ q: ['a', 'b'] }).q).toBe('a');
  });

  it('builds hrefs without empty values or page 1', () => {
    expect(listingHref({})).toBe('/');
    expect(listingHref({ q: 'genome', page: 1 })).toBe('/?q=genome');
    expect(listingHref({ q: 'a b', category: 'c', page: 3 })).toBe('/?q=a+b&category=c&page=3');
  });
});

describe('KnowledgeCard', () => {
  it('[AC-S09-01] shows title, summary, image, category, content owner and published date', () => {
    const { container } = render(<KnowledgeCard item={item} />);
    const link = screen.getByRole('link', { name: item.title });
    expect(link).toHaveAttribute('href', `/knowledge/${item.id}`);
    expect(screen.getByRole('heading', { level: 3, name: item.title })).toBeInTheDocument();
    expect(screen.getByText(item.summary)).toBeInTheDocument();
    // The image repeats what the linked title says, so it is decorative (alt="").
    const image = container.querySelector('img');
    expect(image).toHaveAttribute('src', '/img.png');
    expect(image).toHaveAttribute('alt', '');
    expect(screen.getByText('Research')).toBeInTheDocument();
    expect(screen.getByText('Data Services Team')).toBeInTheDocument();
    const time = screen.getByText('12 March 2026');
    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('datetime', '2026-03-12');
  });

  it('renders a decorative placeholder when there is no image', () => {
    const { container } = render(<KnowledgeCard item={{ ...item, featuredImage: null }} />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(container.querySelector('.kh-card__placeholder')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('StatusBadges', () => {
  it('shows nothing for public published items', () => {
    const { container } = render(<StatusBadges item={item} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('labels restricted items and drafts in text', () => {
    render(<StatusBadges item={{ accessLevel: 'restricted', status: 'draft' }} />);
    expect(screen.getByText('Signed-in only')).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
  });
});

describe('ResultCount', () => {
  it('[AC-S09-02] announces the count in a polite live region', () => {
    render(<ResultCount total={3} q="genome" page={1} totalPages={1} />);
    const region = screen.getByText(/3 results/).closest('p');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toHaveTextContent('3 results for “genome”');
  });

  it('uses the singular and shows the page position', () => {
    const { rerender } = render(<ResultCount total={1} page={1} totalPages={1} />);
    expect(screen.getByText('1 result')).toBeInTheDocument();
    rerender(<ResultCount total={12} categoryName="News" page={2} totalPages={2} />);
    expect(screen.getByText(/12 results/).closest('p')).toHaveTextContent(
      '12 results in News · page 2 of 2',
    );
  });

  it('[AC-S09-03] reads "0 results" for an empty search', () => {
    render(<ResultCount total={0} q="zebrafish" page={1} totalPages={0} />);
    expect(screen.getByText('0 results')).toBeInTheDocument();
  });
});

describe('EmptyState', () => {
  it('[AC-S09-03] offers a clear-search link that keeps the category', () => {
    render(<EmptyState q="zebrafish" category="cat-1" />);
    expect(
      screen.getByRole('heading', { level: 2, name: 'No content matches “zebrafish”' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clear search' })).toHaveAttribute(
      'href',
      '/?category=cat-1',
    );
    expect(screen.getByRole('link', { name: 'Browse all content' })).toHaveAttribute('href', '/');
  });
});

describe('Pagination', () => {
  it('computes a window with gaps', () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(1, 2)).toEqual([1, 2]);
    expect(pageWindow(6, 12)).toEqual([1, null, 5, 6, 7, null, 12]);
    expect(pageWindow(2, 4)).toEqual([1, 2, 3, 4]);
  });

  it('renders nothing for a single page', () => {
    const { container } = render(<Pagination state={{ page: 1 }} totalPages={1} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('[AC-S09-05] is a labelled nav, marks the current page and keeps the query', () => {
    render(<Pagination state={{ q: 'genome', category: 'c1', page: 2 }} totalPages={3} />);
    const nav = screen.getByRole('navigation', { name: 'Pagination' });
    const current = within(nav).getByText('2', { exact: false, selector: '[aria-current]' });
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Page 1' })).toHaveAttribute(
      'href',
      '/?q=genome&category=c1',
    );
    expect(within(nav).getByRole('link', { name: 'Page 3' })).toHaveAttribute(
      'href',
      '/?q=genome&category=c1&page=3',
    );
    expect(within(nav).getByRole('link', { name: 'Previous page' })).toHaveAttribute(
      'href',
      '/?q=genome&category=c1',
    );
    expect(within(nav).getByRole('link', { name: 'Next page' })).toHaveAttribute(
      'href',
      '/?q=genome&category=c1&page=3',
    );
  });

  it('has no previous link on the first page and no next link on the last', () => {
    const { rerender } = render(<Pagination state={{ page: 1 }} totalPages={2} />);
    expect(screen.queryByRole('link', { name: 'Previous page' })).toBeNull();
    rerender(<Pagination state={{ page: 2 }} totalPages={2} />);
    expect(screen.queryByRole('link', { name: 'Next page' })).toBeNull();
  });
});
