import { connection } from 'next/server';
import { streamFile } from '@/lib/api/files';
import { handle } from '@/lib/api/http';

// GET /api/v1/files/{id}: a supporting PDF, if the caller may see its content (D14).
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  return handle(request, '/api/v1/files/[id]', async ({ auth }) => {
    const { id } = await ctx.params;
    return streamFile(id, auth);
  });
}
