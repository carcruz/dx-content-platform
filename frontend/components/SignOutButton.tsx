'use client';

import { useState } from 'react';

/**
 * Ends the BFF session. A same-origin fetch, so the browser sends our Origin (CSRF check,
 * S06); then a full navigation so every server-rendered part forgets the user.
 */
export function SignOutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="kh-header__link kh-header__signin kh-header__button"
      aria-busy={busy}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'same-origin' });
        } finally {
          // A full load: the header and pages must re-render without the session.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign('/');
        }
      }}
    >
      {busy ? 'Signing out…' : 'Sign out'}
    </button>
  );
}
