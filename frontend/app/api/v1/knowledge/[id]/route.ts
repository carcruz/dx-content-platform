import { connection } from 'next/server';
import { handle, ok } from '@/lib/api/http';
import { getKnowledge } from '@/lib/api/knowledge';

// GET /api/v1/knowledge/{id}: one item; 401/404 per the S05 access matrix.
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  return handle(request, '/api/v1/knowledge/[id]', async ({ auth }) => {
    const { id } = await ctx.params;
    return ok({ data: await getKnowledge(id, auth) }, auth);
  });
}
