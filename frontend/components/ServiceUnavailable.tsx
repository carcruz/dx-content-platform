import { StatusPage } from './StatusPage';

/**
 * The outage message (AC-S09-11): plain language, no technical detail or stack trace.
 * Rendered by app/error.tsx and by /unavailable, which the proxy serves with HTTP 503.
 */
export function ServiceUnavailable({ action }: { action?: React.ReactNode }) {
  return (
    <div className="kh-container">
      <StatusPage
        eyebrow="Service unavailable"
        title="Content is temporarily unavailable"
        tone="warning"
      >
        <p className="vf-text-body vf-text-body--2">
          We cannot reach the content service right now. This is usually brief: please try again in
          a minute.
        </p>
        <p className="kh-status__actions">
          {action}
          {/* A full page load on purpose: after an outage, start from a clean client state. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="vf-button vf-button--tertiary" href="/">
            Go to the home page
          </a>
        </p>
      </StatusPage>
    </div>
  );
}
