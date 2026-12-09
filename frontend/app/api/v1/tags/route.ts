import { connection } from 'next/server';
import { handle, ok } from '@/lib/api/http';
import { listTags } from '@/lib/api/knowledge';

// GET /api/v1/tags: public taxonomy, sorted by name.
export async function GET(request: Request) {
  await connection();
  return handle(request, '/api/v1/tags', async () =>
    ok({ data: await listTags() }, { kind: 'anonymous' }),
  );
}
