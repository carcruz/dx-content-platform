// Who is calling /api/v1. The single place where request credentials become an `Auth`:
// a bearer token (other channels, S07) or the kh_session cookie (browsers, S06).
import { resolveSession } from '@/lib/auth/current';
import { tokenRoles } from '@/lib/auth/oauth';
import { sessionFromCookieHeader, type Session } from '@/lib/auth/session';
import { ApiError } from './errors';
import type { Auth } from './types';

const BEARER = /^Bearer\s+([A-Za-z0-9\-._~+/]+=*)\s*$/i;

export interface ResolvedAuth {
  auth: Auth;
  /** `Set-Cookie` to send with the response (renewed or cleared session). */
  setCookie?: string;
  /** A session cookie was sent but cannot be used (expired refresh, tampered, revoked). */
  sessionInvalid: boolean;
}

export const authFromSession = (s: Session): Auth => ({
  kind: 'bearer',
  token: s.accessToken,
  roles: s.user.roles,
  session: { sid: s.sid, name: s.user.name },
});

/**
 * Resolves the caller from the request. A bearer header wins and is passed through as is:
 * Drupal validates it on every forwarded call. Otherwise the session cookie is decrypted
 * and, if its access token expired, refreshed once. Nothing at all means anonymous.
 */
export async function resolveAuth(request: Request): Promise<ResolvedAuth> {
  const match = request.headers.get('authorization')?.match(BEARER);
  if (match?.[1]) return { auth: { kind: 'bearer', token: match[1] }, sessionInvalid: false };
  const resolved = await resolveSession(sessionFromCookieHeader(request.headers.get('cookie')));
  return {
    auth: resolved.session ? authFromSession(resolved.session) : { kind: 'anonymous' },
    setCookie: resolved.setCookie,
    sessionInvalid: resolved.invalid,
  };
}

/**
 * The caller's Drupal roles. Anonymous: none. Known roles (session): as stored.
 * A raw bearer token: asked from Simple OAuth's token debug endpoint. Any failure other
 * than an invalid token yields no roles, so privileged checks fail closed.
 */
export async function rolesFor(auth: Auth): Promise<string[]> {
  if (auth.kind === 'anonymous') return [];
  if (auth.roles) return auth.roles;
  let roles: string[] | null;
  try {
    roles = await tokenRoles(auth.token);
  } catch {
    return [];
  }
  if (roles === null) {
    throw new ApiError(401, 'authentication_required', 'Your session is invalid or has expired.');
  }
  auth.roles = roles;
  return roles;
}

export const isEditor = (roles: string[]): boolean => roles.includes('editor');

/** Role label for logs: never the token. */
export const logUser = (auth: Auth): string =>
  auth.kind === 'anonymous'
    ? 'anonymous'
    : auth.roles?.filter((r) => r !== 'authenticated').join(',') || 'authenticated';
