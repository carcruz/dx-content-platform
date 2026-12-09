'use client';

import { ServiceUnavailable } from '@/components/ServiceUnavailable';

/**
 * Error boundary for every page. Production builds never pass server error details to
 * the browser, so only the generic, user-facing message is shown (no stack trace).
 * The HTTP 503 for a CMS outage is set before rendering by proxy.ts (AC-S09-11).
 */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <ServiceUnavailable
      action={
        <button type="button" className="vf-button vf-button--primary" onClick={() => retry()}>
          Try again
        </button>
      }
    />
  );
}
