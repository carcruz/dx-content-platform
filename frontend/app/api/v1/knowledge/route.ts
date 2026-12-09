import { connection } from 'next/server';
import { handle, ok } from '@/lib/api/http';
import { listKnowledge } from '@/lib/api/knowledge';
import { readJson } from '@/lib/api/request';
import { searchParamsToObject } from '@/lib/api/schemas';
import { createKnowledge } from '@/lib/api/write';

// GET /api/v1/knowledge: list, search, filter, paginate (spec S07).
export async function GET(request: Request) {
  await connection();
  return handle(request, '/api/v1/knowledge', async ({ url, auth }) => {
    const query = searchParamsToObject(url.searchParams);
    return ok(await listKnowledge(query, auth), auth);
  });
}

// POST /api/v1/knowledge: create (editor, spec S08). 201 with a Location header.
export async function POST(request: Request) {
  await connection();
  return handle(request, '/api/v1/knowledge', async ({ auth }) => {
    const item = await createKnowledge(() => readJson(request), auth);
    return Response.json(
      { data: item },
      {
        status: 201,
        headers: {
          Location: `/api/v1/knowledge/${item.id}`,
          'Cache-Control': 'private, no-store',
        },
      },
    );
  });
}
