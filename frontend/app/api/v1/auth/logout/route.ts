import { connection } from 'next/server';
import { handle } from '@/lib/api/http';
import { signOut } from '@/lib/auth/login';
import { sessionSetCookie } from '@/lib/auth/session';

// POST /api/v1/auth/logout: revokes the session and clears the cookie (spec S06). 204.
export async function POST(request: Request) {
  await connection();
  return handle(
    request,
    '/api/v1/auth/logout',
    async ({ auth }) => {
      signOut(auth);
      return new Response(null, {
        status: 204,
        headers: { 'Cache-Control': 'no-store', 'Set-Cookie': sessionSetCookie(null) },
      });
    },
    { tolerateInvalidSession: true },
  );
}
