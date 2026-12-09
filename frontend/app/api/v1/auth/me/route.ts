import { connection } from 'next/server';
import { rolesFor } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/errors';
import { handle } from '@/lib/api/http';
import { currentUser } from '@/lib/auth/login';
import { tokenUserName } from '@/lib/auth/oauth';

const signedOut = () => new ApiError(401, 'authentication_required', 'You are not signed in.');
const HEADERS = { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' };

// GET /api/v1/auth/me: the signed-in user (session) or the token's user (bearer); else 401.
export async function GET(request: Request) {
  await connection();
  return handle(request, '/api/v1/auth/me', async ({ auth }) => {
    if (auth.kind === 'anonymous') throw signedOut();
    const fromSession = currentUser(auth);
    if (fromSession) return Response.json(fromSession, { headers: HEADERS });
    const roles = await rolesFor(auth);
    const name = await tokenUserName(auth.token);
    if (!name) throw signedOut();
    const known = roles.filter((r) => r === 'reader' || r === 'editor');
    return Response.json({ name, roles: known }, { headers: HEADERS });
  });
}
