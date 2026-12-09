import { connection } from 'next/server';
import { renderMetrics } from '@/lib/metrics';

// Prometheus scrape endpoint (spec S11). Not wrapped in withMetrics: a scrape
// every 15s would otherwise dominate the RED dashboards.
export async function GET() {
  await connection();
  const { body, contentType } = await renderMetrics();
  return new Response(body, {
    headers: { 'Content-Type': contentType, 'Cache-Control': 'no-store' },
  });
}
