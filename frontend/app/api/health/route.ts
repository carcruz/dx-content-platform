import { connection } from 'next/server';
import { withMetrics } from '@/lib/metrics';

// Liveness: independent of upstreams (AC-S07-09).
export const GET = withMetrics(
  '/api/health',
  async () => {
    await connection();
    return Response.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } });
  },
  { quiet: true },
);
