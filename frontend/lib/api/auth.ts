// Who is calling /api/v1. The single place where request credentials become an `Auth`.
// S07 supports bearer passthrough; S06 adds the kh_session cookie here, and nowhere else.
import { drupalFetch } from './drupal';
import { ApiError } from './errors';
import type { Auth } from './types';

const BEARER = /^Bearer\s+([A-Za-z0-9\-._~+/]+=*)\s*$/i;

/**
 * Resolves the caller from the request. No (or a non-bearer) Authorization header means
 * anonymous. The token is never validated here: Drupal does that on every forwarded call,
 * so an invalid token surfaces as 401 from the CMS.
 */
export async function resolveAuth(request: Request): Promise<Auth> {
  const match = request.headers.get('authorization')?.match(BEARER);
  if (match?.[1]) return { kind: 'bearer', token: match[1] };
  return { kind: 'anonymous' };
}

/**
 * The caller's Drupal roles. Anonymous: none. Known roles (session): as stored.
 * A raw bearer token: asked from Simple OAuth's token debug endpoint. Any failure other
 * than an invalid token yields no roles, so privileged checks fail closed.
 */
export async function rolesFor(auth: Auth): Promise<string[]> {
  if (auth.kind === 'anonymous') return [];
  if (auth.roles) return auth.roles;
  const res = await drupalFetch('/oauth/debug?_format=json', { auth, accept: 'application/json' });
  if (res.status === 401) {
    throw new ApiError(401, 'authentication_required', 'Your session is invalid or has expired.');
  }
  if (!res.ok) return [];
  const body = (await res.json().catch(() => null)) as { roles?: unknown } | null;
  const roles = Array.isArray(body?.roles)
    ? body.roles.filter((r): r is string => typeof r === 'string')
    : [];
  auth.roles = roles;
  return roles;
}

export const isEditor = (roles: string[]): boolean => roles.includes('editor');

/** Role label for logs: never the token. */
export const logUser = (auth: Auth): string =>
  auth.kind === 'anonymous'
    ? 'anonymous'
    : auth.roles?.filter((r) => r !== 'authenticated').join(',') || 'authenticated';
