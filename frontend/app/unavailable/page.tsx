import type { Metadata } from 'next';
import { ServiceUnavailable } from '@/components/ServiceUnavailable';

export const metadata: Metadata = {
  title: 'Content temporarily unavailable',
  robots: { index: false },
};

/** Served by the proxy, with HTTP 503, when the CMS is down (AC-S09-11). */
export default function UnavailablePage() {
  return (
    <ServiceUnavailable
      action={
        // The proxy serves this page at the original URL, so href="" reloads that URL.
        <a className="vf-button vf-button--primary" href="">
          Try again
        </a>
      }
    />
  );
}
