import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusPage } from '@/components/StatusPage';

export const metadata: Metadata = { title: 'Page not found' };

/** VF-styled 404 (AC-S09-08). Also used for drafts, which are 404 to non-editors (D15). */
export default function NotFound() {
  return (
    <div className="kh-container">
      <StatusPage eyebrow="Error 404" title="Page not found">
        <p className="vf-text-body vf-text-body--2">
          We could not find that page. It may have been moved, unpublished, or the address may be
          mistyped.
        </p>
        <p className="kh-status__actions">
          <Link className="vf-button vf-button--primary" href="/">
            Browse all content
          </Link>
        </p>
      </StatusPage>
    </div>
  );
}
