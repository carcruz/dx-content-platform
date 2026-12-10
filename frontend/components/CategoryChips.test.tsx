import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CategoryChips } from './CategoryChips';

afterEach(cleanup);

const categories = [
  { id: 'r', name: 'Research' },
  { id: 'n', name: 'News' },
];

describe('CategoryChips (S09)', () => {
  it('[AC-S09-04] links each category, keeping the keyword', () => {
    render(<CategoryChips categories={categories} q="genome" />);
    expect(screen.getByRole('link', { name: 'Research' })).toHaveAttribute(
      'href',
      '/?q=genome&category=r',
    );
  });

  it('[AC-S09-12] marks All as current when no category is chosen', () => {
    render(<CategoryChips categories={categories} q="genome" />);
    const all = screen.getByRole('link', { name: 'All' });
    expect(all).toHaveAttribute('aria-current', 'page');
    expect(all).toHaveAttribute('href', '/?q=genome');
    expect(screen.queryByText('✕')).toBeNull();
  });

  it('[AC-S09-12] lets the chosen chip remove the filter, keeping the keyword', () => {
    render(<CategoryChips categories={categories} q="genome" category="r" />);
    const chosen = screen.getByRole('link', { name: 'Research, selected. Remove filter' });
    expect(chosen).toHaveAttribute('href', '/?q=genome');
    expect(chosen).toHaveTextContent('✕');
    expect(screen.getByRole('link', { name: 'All' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'News' })).toHaveAttribute(
      'href',
      '/?q=genome&category=n',
    );
  });
});
