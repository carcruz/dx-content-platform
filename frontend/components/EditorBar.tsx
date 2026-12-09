import Link from 'next/link';
import type { KnowledgeSummary } from '@/lib/api/types';

type Item = Pick<KnowledgeSummary, 'id' | 'title' | 'status' | 'accessLevel'>;

/** Who can open this page, in one sentence, for the editor looking at it. */
export function visibilityText(item: Item): { label: string; text: string } {
  if (item.status === 'draft')
    return {
      label: 'Draft',
      text: 'Only editors can see this page. Readers and the public get "not found" until you publish it.',
    };
  if (item.accessLevel === 'restricted')
    return {
      label: 'Signed-in only',
      text: 'Readers who sign in can see this page. The public is asked to sign in.',
    };
  return { label: 'Published', text: 'Everyone can see this page.' };
}

/**
 * Editors only (the page renders it when the session has the editor role): who can see
 * this item, with Edit next to it. Closes the gap between the editor's view, which
 * includes drafts, and what readers and the public get. Rendering it changes no access.
 */
export function EditorBar({ item }: { item: Item }) {
  const { label, text } = visibilityText(item);
  return (
    <aside
      className={`kh-editor-bar kh-editor-bar--${item.status === 'draft' ? 'draft' : item.accessLevel}`}
      aria-label="Editor view"
    >
      <p className="kh-editor-bar__text">
        <strong>{label}.</strong> {text}
      </p>
      <p className="kh-editor-bar__actions">
        <Link
          className="vf-button vf-button--secondary vf-button--sm"
          href={`/editor/${item.id}/edit`}
        >
          Edit<span className="vf-u-sr-only"> {item.title}</span>
        </Link>
        <Link className="vf-link" href="/editor">
          Manage content
        </Link>
      </p>
    </aside>
  );
}
