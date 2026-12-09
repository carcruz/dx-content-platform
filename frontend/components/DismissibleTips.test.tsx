import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DismissibleTips } from './DismissibleTips';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderTips() {
  return render(
    <main>
      <h1>Find research news</h1>
      <DismissibleTips role="visitor" next="/?q=genome" titleId="t">
        <p id="t">New here?</p>
      </DismissibleTips>
    </main>,
  );
}

describe('DismissibleTips', () => {
  it('is a labelled region with a real form post (works without JavaScript)', () => {
    const { container } = renderTips();
    expect(screen.getByRole('region', { name: 'New here?' })).toBeInTheDocument();
    const form = container.querySelector('form')!;
    expect(form).toHaveAttribute('method', 'post');
    expect(form).toHaveAttribute('action', '/tips');
    expect(container.querySelector('input[name="role"]')).toHaveValue('visitor');
    expect(container.querySelector('input[name="next"]')).toHaveValue('/?q=genome');
  });

  it('hides in place, moves focus to the page heading and announces it', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetch);
    renderTips();
    fireEvent.click(screen.getByRole('button', { name: 'Hide these tips' }));
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull());
    expect(fetch).toHaveBeenCalledWith('/tips', expect.objectContaining({ method: 'POST' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Tips hidden.');
  });

  it('falls back to the plain form post when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const submit = vi
      .spyOn(HTMLFormElement.prototype, 'submit')
      .mockImplementation(() => undefined);
    renderTips();
    fireEvent.click(screen.getByRole('button', { name: 'Hide these tips' }));
    await waitFor(() => expect(submit).toHaveBeenCalled());
    expect(screen.getByRole('region')).toBeInTheDocument();
    submit.mockRestore();
  });
});
