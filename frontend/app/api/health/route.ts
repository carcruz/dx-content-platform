import { connection } from 'next/server';

// Liveness: independent of upstreams (AC-S07-09).
export async function GET() {
  await connection();
  return Response.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } });
}
