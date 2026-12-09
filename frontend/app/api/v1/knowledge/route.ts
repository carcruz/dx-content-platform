import { connection } from 'next/server';
import { handle, ok } from '@/lib/api/http';
import { listKnowledge } from '@/lib/api/knowledge';
import { searchParamsToObject } from '@/lib/api/schemas';

// GET /api/v1/knowledge: list, search, filter, paginate (spec S07).
export async function GET(request: Request) {
  await connection();
  return handle(request, '/api/v1/knowledge', async ({ url, auth }) => {
    const query = searchParamsToObject(url.searchParams);
    return ok(await listKnowledge(query, auth), auth);
  });
}
