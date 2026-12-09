'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import type { KnowledgeSummary } from '@/lib/api/types';
import { saveHeading, type SaveOutcome } from './save-outcome';
import { audience } from './visibility';

/**
 * Confirmation after a save (GOV.UK success banner pattern): what happened, who can see
 * the item now, and where to go next. It takes focus on load, so screen reader and
 * keyboard users start from the confirmation instead of the top of the page.
 */
export function SaveNotice({
  outcome,
  item,
}: {
  outcome: SaveOutcome;
  item: Pick<KnowledgeSummary, 'id' | 'title' | 'status' | 'accessLevel'>;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const draft = item.status === 'draft';
  return (
    <section
      className={`kh-save-notice${draft ? ' kh-save-notice--draft' : ''}`}
      aria-labelledby="save-notice-title"
    >
      <h2 id="save-notice-title" ref={heading} tabIndex={-1} className="kh-save-notice__title">
        {saveHeading(outcome, item)}
      </h2>
      <div className="kh-save-notice__body">
        <p>
          <strong>{item.title}</strong>
          {draft
            ? ' is a draft. Only editors can see it. Publish it when it is ready.'
            : ` is live. ${audience(item.accessLevel)} can read it.`}
        </p>
        <ul className="kh-save-notice__next" aria-label="What next">
          <li>
            <Link className="vf-link" href="/editor">
              Back to Manage content
            </Link>
          </li>
          <li>
            <Link className="vf-link" href={`/editor/${item.id}/edit`}>
              Edit again
            </Link>
          </li>
          <li>
            <Link className="vf-link" href="/editor/new">
              Create another item
            </Link>
          </li>
        </ul>
      </div>
    </section>
  );
}
