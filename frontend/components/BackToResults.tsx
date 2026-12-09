'use client';

import Link from 'next/link';
import { useEffect, useSyncExternalStore } from 'react';

/** sessionStorage key: the last listing URL with a search, filter or page in this tab. */
const KEY = 'kh_last_listing';
const noop = () => () => {};

/**
 * On the listing: remembers its URL when it has a search, filter or page, so the detail
 * page can link back to exactly those results. Per tab, nothing leaves the browser.
 */
export function RememberListing({ href }: { href: string }) {
  useEffect(() => {
    try {
      if (href === '/') sessionStorage.removeItem(KEY);
      else sessionStorage.setItem(KEY, href);
    } catch {
      // storage unavailable (private mode): the back link stays generic
    }
  }, [href]);
  return null;
}

/**
 * "Back to results" when the reader came through a search or filter in this tab;
 * "Back to all content" otherwise, and on the server (no flash of a wrong target).
 */
export function BackToResults() {
  const last = useSyncExternalStore(
    noop,
    () => {
      try {
        const value = sessionStorage.getItem(KEY);
        return value?.startsWith('/?') ? value : null; // listing URLs only
      } catch {
        return null;
      }
    },
    () => null,
  );
  return (
    <Link className="vf-link" href={last ?? '/'}>
      {last ? '← Back to results' : '← Back to all content'}
    </Link>
  );
}
