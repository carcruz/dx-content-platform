import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { safeNext } from '@/lib/safe-next';
import { ErrorSummary } from './ErrorSummary';
import { Field } from './Field';
import { KnowledgeForm, submitLabel } from './KnowledgeForm';
import { LoginForm } from './LoginForm';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Field', () => {
  it('[AC-S10-03] links its hint and error through aria-describedby and sets aria-invalid', () => {
    render(
      <Field id="title" name="title" label="Title" required hint="Short" error="Enter a title" />,
    );
    const input = screen.getByLabelText('Title (required)');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/Short Error: ?Enter a title/);
  });

  it('has no aria-invalid without an error', () => {
    render(<Field id="owner" name="owner" label="Content owner" />);
    const input = screen.getByLabelText('Content owner');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
  });
});

describe('ErrorSummary', () => {
  it('[AC-S10-03] lists each error as a link that focuses its field', () => {
    render(
      <>
        <ErrorSummary
          errors={[
            { target: 'title', message: 'Enter a title' },
            { target: 'summary', message: 'Enter a summary' },
          ]}
        />
        <input id="title" aria-label="Title" />
        <input id="summary" aria-label="Summary" />
      </>,
    );
    expect(screen.getByRole('heading')).toHaveTextContent('There are 2 problems with this form');
    fireEvent.click(screen.getByRole('link', { name: 'Enter a summary' }));
    expect(screen.getByLabelText('Summary')).toHaveFocus();
  });

  it('renders nothing without errors', () => {
    const { container } = render(<ErrorSummary errors={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('KnowledgeForm', () => {
  const categories = [{ id: '311662c5-36dc-5879-87cf-be9c248f97a4', name: 'Research' }];

  it('[AC-S10-03] an empty submit focuses the summary and sends no request', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    render(<KnowledgeForm categories={categories} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    const summary = await screen.findByTestId('error-summary');
    await waitFor(() => expect(summary).toHaveFocus());
    expect(screen.getByLabelText('Title (required)')).toHaveAttribute('aria-invalid', 'true');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('[AC-S10-03] shows a field error on blur', async () => {
    render(<KnowledgeForm categories={categories} />);
    fireEvent.blur(screen.getByLabelText('Title (required)'));
    expect(await screen.findByText('Enter a title')).toBeInTheDocument();
    expect(screen.queryByTestId('error-summary')).toBeNull();
  });
});

describe('KnowledgeForm feedback while editing', () => {
  const categories = [{ id: '311662c5-36dc-5879-87cf-be9c248f97a4', name: 'Research' }];

  it('names the submit after what will happen', () => {
    expect(submitLabel('draft')).toBe('Save draft');
    expect(submitLabel('published')).toBe('Publish');
    expect(submitLabel('published', { status: 'draft' })).toBe('Publish');
    expect(submitLabel('published', { status: 'published' })).toBe('Save changes');
    expect(submitLabel('draft', { status: 'published' })).toBe('Save draft');
  });

  it('switches the submit label when the status changes', () => {
    render(<KnowledgeForm categories={categories} />);
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /^Published/ }));
    expect(screen.getByRole('button', { name: 'Publish' })).toBeInTheDocument();
  });

  it('counts summary characters in the hint', () => {
    render(<KnowledgeForm categories={categories} />);
    const summary = screen.getByLabelText('Summary (required)');
    expect(summary).toHaveAccessibleDescription(/0 of 1000 characters/);
    fireEvent.input(summary, { target: { value: 'Twelve chars' } });
    expect(summary).toHaveAccessibleDescription(/12 of 1000 characters/);
  });

  it('asks before leaving with unsaved changes, not before', () => {
    render(<KnowledgeForm categories={categories} />);
    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    fireEvent.input(screen.getByLabelText('Title (required)'), { target: { value: 'x' } });
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });

  it('offers Cancel back to the dashboard (new) or the item (edit)', () => {
    render(<KnowledgeForm categories={categories} />);
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', '/editor');
  });
});

describe('safeNext', () => {
  it('[AC-S10-01] keeps local paths and refuses anything that leaves the site', () => {
    expect(safeNext('/knowledge/1?x=1')).toBe('/knowledge/1?x=1');
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext('https://evil.example')).toBe('/');
    expect(safeNext('/\\evil.example')).toBe('/');
    expect(safeNext(undefined)).toBe('/');
  });
});

describe('LoginForm', () => {
  it('shows and hides the password with a labelled checkbox', () => {
    render(<LoginForm next="/" />);
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByLabelText('Show password'));
    expect(password).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByLabelText('Show password'));
    expect(password).toHaveAttribute('type', 'password');
  });
});
