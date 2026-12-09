import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusPage } from '@/components/StatusPage';

export const metadata: Metadata = { title: 'Access denied', robots: { index: false } };

/** Rendered by forbidden() with HTTP 403: a signed-in user without the editor role (S10). */
export default function Forbidden() {
  return (
    <div className="kh-container">
      <StatusPage eyebrow="Error 403" title="You do not have access to this page" tone="warning">
        <p className="vf-text-body vf-text-body--2">
          Creating and editing content is limited to editors. If you need editor access, ask the
          Knowledge Hub administrators.
        </p>
        <p className="kh-status__actions">
          <Link className="vf-button vf-button--primary" href="/">
            Browse content
          </Link>
        </p>
      </StatusPage>
    </div>
  );
}
