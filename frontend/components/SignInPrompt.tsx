import Link from 'next/link';
import { StatusPage } from './StatusPage';

/** Shown instead of a restricted item to anonymous users (API 401, AC-S09-07). */
export function SignInPrompt({ next }: { next: string }) {
  return (
    <div className="kh-container">
      <StatusPage eyebrow="Restricted content" title="Sign in to view this content" tone="warning">
        <p className="vf-text-body vf-text-body--2">
          This item is available to signed-in staff and partners only. Sign in with your Knowledge
          Hub account to read it.
        </p>
        <p className="kh-status__actions">
          <Link
            className="vf-button vf-button--primary"
            href={`/login?next=${encodeURIComponent(next)}`}
          >
            Sign in
          </Link>
          <Link className="vf-button vf-button--tertiary" href="/">
            Browse public content
          </Link>
        </p>
      </StatusPage>
    </div>
  );
}
