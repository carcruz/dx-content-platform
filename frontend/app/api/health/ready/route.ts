import { connection } from 'next/server';
import { checkReadiness } from '@/lib/health';

// Readiness: the CMS is reachable. Used by the blackbox probes (S11).
export async function GET() {
  await connection();
  const result = await checkReadiness(process.env.CMS_INTERNAL_URL ?? 'http://cms:8080');
  return Response.json(result, {
    status: result.status === 'ok' ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
