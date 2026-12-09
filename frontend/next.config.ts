import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Minimal self-contained server for the Docker runtime stage (S09).
  output: 'standalone',
  poweredByHeader: false,
  // No image optimiser: CMS images are served as-is with explicit dimensions. This keeps
  // sharp (about 20 MB of native code) out of the runtime image (AC-S09-10).
  images: { unoptimized: true },
  // forbidden() renders app/forbidden.tsx with a real HTTP 403 (readers on /editor/*,
  // AC-S10-02). Experimental in 16.x; the alternative is a 200 page saying "forbidden".
  experimental: { authInterrupts: true },
  // Cache Components is off on purpose. Every content page depends on the caller (anonymous,
  // reader, editor) and on the URL, so there is no shared static shell worth prerendering.
  // With it on, Next.js commits to HTTP 200 before the page renders, so a missing item
  // could not return a real 404 (AC-S09-08). Without it, notFound() runs before streaming
  // starts and the status is correct.
};

export default nextConfig;
