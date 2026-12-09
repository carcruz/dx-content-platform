import { connection } from 'next/server';
import { checkReadiness } from '@/lib/health';
import { trackUpstream, withMetrics } from '@/lib/metrics';
import { requestIdHeader } from '@/lib/request-id';

// Readiness: the CMS is reachable. Used by the blackbox probes (S11).
// The CMS call is counted as upstream operation `health`.
const trackedFetch: typeof fetch = (input, init) => {
  const headers = new Headers(init?.headers);
  for (const [name, value] of Object.entries(requestIdHeader())) headers.set(name, value);
  return trackUpstream('health', () => fetch(input, { ...init, headers }));
};

export const GET = withMetrics(
  '/api/health/ready',
  async () => {
    await connection();
    const cmsUrl = process.env.CMS_INTERNAL_URL ?? 'http://cms:8080';
    const result = await checkReadiness(cmsUrl, trackedFetch);
    return Response.json(result, {
      status: result.status === 'ok' ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  },
  { quiet: true },
);
