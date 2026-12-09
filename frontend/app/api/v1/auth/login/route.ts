import { connection } from 'next/server';
import { ApiError } from '@/lib/api/errors';
import { assertSameOrigin, handle } from '@/lib/api/http';
import { readJson, zodDetails } from '@/lib/api/request';
import { loginSchema, signIn } from '@/lib/auth/login';
import { sessionSetCookie } from '@/lib/auth/session';

// POST /api/v1/auth/login: password grant on the server, encrypted cookie to the browser
// (spec S06). The body never contains a token.
export async function POST(request: Request) {
  await connection();
  return handle(
    request,
    '/api/v1/auth/login',
    async () => {
      // Login CSRF: only our own pages may sign a browser in.
      if (request.headers.has('origin')) assertSameOrigin(request);
      const parsed = loginSchema.safeParse(await readJson(request));
      if (!parsed.success) {
        throw new ApiError(
          422,
          'validation_failed',
          'Invalid sign-in details',
          zodDetails(parsed.error),
        );
      }
      const { user, sealed } = await signIn(parsed.data);
      return Response.json(user, {
        headers: { 'Cache-Control': 'no-store', 'Set-Cookie': sessionSetCookie(sealed) },
      });
    },
    { tolerateInvalidSession: true },
  );
}
