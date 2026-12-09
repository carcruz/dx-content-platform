import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Minimal self-contained server for the Docker runtime stage (S09).
  output: 'standalone',
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
