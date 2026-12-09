import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { EditorBar } from './EditorBar';

afterEach(cleanup);

const item = {
  id: 'dc0e178b-b843-5c28-8770-b972e3ae280e',
  title: 'User survey results',
  status: 'published' as const,
  accessLevel: 'public' as const,
};

describe('EditorBar', () => {
  it('says a draft is hidden from readers and the public', () => {
    render(<EditorBar item={{ ...item, status: 'draft', accessLevel: 'restricted' }} />);
    const bar = screen.getByRole('complementary', { name: 'Editor view' });
    expect(bar).toHaveTextContent('Draft. Only editors can see this page.');
  });

  it('says a signed-in only item is visible to readers who sign in', () => {
    render(<EditorBar item={{ ...item, accessLevel: 'restricted' }} />);
    expect(screen.getByRole('complementary')).toHaveTextContent(
      'Signed-in only. Readers who sign in can see this page.',
    );
  });

  it('says a public item is visible to everyone, with Edit and Manage content', () => {
    render(<EditorBar item={item} />);
    expect(screen.getByRole('complementary')).toHaveTextContent('Everyone can see this page.');
    expect(
      // jsdom drops the space before the visually hidden title; browsers keep it.
      screen.getByRole('link', { name: /^Edit\s?User survey results$/ }),
    ).toHaveAttribute('href', `/editor/${item.id}/edit`);
    expect(screen.getByRole('link', { name: 'Manage content' })).toHaveAttribute('href', '/editor');
  });
});
