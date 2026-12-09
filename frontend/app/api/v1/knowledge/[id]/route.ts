import { connection } from 'next/server';
import { handle, ok } from '@/lib/api/http';
import { getKnowledge } from '@/lib/api/knowledge';
import { readJson } from '@/lib/api/request';
import { updateKnowledge } from '@/lib/api/write';

// GET /api/v1/knowledge/{id}: one item; 401/404 per the S05 access matrix.
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  return handle(request, '/api/v1/knowledge/[id]', async ({ auth }) => {
    const { id } = await ctx.params;
    return ok({ data: await getKnowledge(id, auth) }, auth);
  });
}

// PATCH /api/v1/knowledge/{id}: partial update (editor, spec S08).
export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  return handle(request, '/api/v1/knowledge/[id]', async ({ auth }) => {
    const { id } = await ctx.params;
    const item = await updateKnowledge(id, () => readJson(request), auth);
    return Response.json({ data: item }, { headers: { 'Cache-Control': 'private, no-store' } });
  });
}
