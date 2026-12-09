import { connection } from 'next/server';
import { handle } from '@/lib/api/http';
import { uploadImage } from '@/lib/api/write';

// POST /api/v1/uploads/images (editor, spec S08): type checked from the content. 201.
export async function POST(request: Request) {
  await connection();
  return handle(request, '/api/v1/uploads/images', async ({ auth }) =>
    Response.json(await uploadImage(request, auth), {
      status: 201,
      headers: { 'Cache-Control': 'private, no-store' },
    }),
  );
}
