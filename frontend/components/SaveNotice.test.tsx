import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { parseSaveOutcome } from './save-outcome';
import { SaveNotice } from './SaveNotice';

afterEach(cleanup);

const item = {
  id: '9f4e84d5-abc3-5627-abdb-93035867dbcb',
  title: 'Reference genomes',
  status: 'published' as const,
  accessLevel: 'public' as const,
};

describe('parseSaveOutcome', () => {
  it('reads created and updated, treats the old saved=1 as updated, ignores the rest', () => {
    expect(parseSaveOutcome('created')).toBe('created');
    expect(parseSaveOutcome('updated')).toBe('updated');
    expect(parseSaveOutcome('1')).toBe('updated');
    expect(parseSaveOutcome(undefined)).toBeNull();
    expect(parseSaveOutcome('yes')).toBeNull();
  });
});

describe('SaveNotice', () => {
  it('names the action, says who can read it and takes focus', () => {
    render(<SaveNotice outcome="created" item={item} />);
    const heading = screen.getByRole('heading', { level: 2, name: 'Published' });
    expect(heading).toHaveFocus();
    expect(screen.getByText(/is live\. Everyone can read it\./)).toBeInTheDocument();
  });

  it('says a restricted item is for signed-in users only', () => {
    render(<SaveNotice outcome="updated" item={{ ...item, accessLevel: 'restricted' }} />);
    expect(screen.getByRole('heading', { name: 'Changes published' })).toBeInTheDocument();
    expect(screen.getByText(/Only signed-in users can read it/)).toBeInTheDocument();
  });

  it('says a draft is visible to editors only', () => {
    render(<SaveNotice outcome="created" item={{ ...item, status: 'draft' }} />);
    expect(screen.getByRole('heading', { name: 'Saved as draft' })).toBeInTheDocument();
    expect(screen.getByText(/Only editors can see it/)).toBeInTheDocument();
  });

  it('offers the next steps', () => {
    render(<SaveNotice outcome="updated" item={item} />);
    const next = screen.getByRole('list', { name: 'What next' });
    expect(next).toHaveTextContent('Back to Manage content');
    expect(screen.getByRole('link', { name: 'Edit again' })).toHaveAttribute(
      'href',
      `/editor/${item.id}/edit`,
    );
    expect(screen.getByRole('link', { name: 'Create another item' })).toHaveAttribute(
      'href',
      '/editor/new',
    );
  });
});
