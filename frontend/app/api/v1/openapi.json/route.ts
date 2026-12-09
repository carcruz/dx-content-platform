import { connection } from 'next/server';
import { handle } from '@/lib/api/http';
import openapi from '@/lib/api/openapi.json';

// GET /api/v1/openapi.json: the contract (docs/openapi.yaml, synced at build time).
export async function GET(request: Request) {
  await connection();
  return handle(request, '/api/v1/openapi.json', async () =>
    Response.json(openapi, { headers: { 'Cache-Control': 'public, max-age=300' } }),
  );
}
