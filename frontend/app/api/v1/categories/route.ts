import { connection } from 'next/server';
import { handle, ok } from '@/lib/api/http';
import { listCategories } from '@/lib/api/knowledge';

// GET /api/v1/categories: public taxonomy, sorted by name.
export async function GET(request: Request) {
  await connection();
  return handle(request, '/api/v1/categories', async () =>
    ok({ data: await listCategories() }, { kind: 'anonymous' }),
  );
}
