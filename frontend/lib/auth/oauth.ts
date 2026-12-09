// Drupal Simple OAuth calls made by the BFF as the confidential client `frontend-bff`
// (D5, D24). Server side only: the client secret and the tokens never reach a browser.
import { cmsInternalUrl, upstreamTimeoutMs } from '@/lib/api/config';
import { drupalFetch } from '@/lib/api/drupal';
import { upstreamUnavailable } from '@/lib/api/errors';
import { trackUpstream } from '@/lib/metrics';

export interface TokenSet {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

/** Thrown when Drupal rejects the grant (wrong credentials, invalid refresh token). */
export class GrantRejected extends Error {
  constructor() {
    super('OAuth grant rejected');
    this.name = 'GrantRejected';
  }
}

async function tokenRequest(params: Record<string, string>): Promise<TokenSet> {
  const body = new URLSearchParams({
    ...params,
    client_id: process.env.OAUTH_CLIENT_ID ?? 'frontend-bff',
    client_secret: process.env.OAUTH_CLIENT_SECRET ?? '',
  });
  const res = await trackUpstream(`oauth.${params.grant_type}`, () =>
    fetch(new URL('/oauth/token', cmsInternalUrl()), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body,
      signal: AbortSignal.timeout(upstreamTimeoutMs()),
      cache: 'no-store',
    }).catch(() => {
      throw upstreamUnavailable();
    }),
  );
  const json = (await res.json().catch(() => null)) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  } | null;
  // OAuth answers 400 invalid_grant / 401 invalid_client for rejected grants.
  if (res.status === 400 || res.status === 401) throw new GrantRejected();
  if (!res.ok || !json?.access_token || !json.refresh_token) {
    throw upstreamUnavailable();
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: Date.now() + (json.expires_in ?? 900) * 1000,
  };
}

export const passwordGrant = (username: string, password: string) =>
  tokenRequest({ grant_type: 'password', username, password });

export const refreshGrant = (refreshToken: string) =>
  tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken });

/**
 * The roles a token carries, from Simple OAuth's debug endpoint (D24). Drupal may return
 * them as an array or as an object with numeric keys. null when the token is invalid.
 */
export async function tokenRoles(token: string): Promise<string[] | null> {
  const res = await drupalFetch('/oauth/debug?_format=json', {
    auth: { kind: 'bearer', token },
    accept: 'application/json',
  });
  if (res.status === 401) return null;
  // A valid token without the debug permission: no known roles, privileged checks fail closed.
  if (res.status === 403) return [];
  if (!res.ok) throw upstreamUnavailable();
  const body = (await res.json().catch(() => null)) as { roles?: unknown } | null;
  return parseRoles(body?.roles);
}

/** The user name behind a token (OpenID Connect userinfo). null when the token is invalid. */
export async function tokenUserName(token: string): Promise<string | null> {
  const res = await drupalFetch('/oauth/userinfo', {
    auth: { kind: 'bearer', token },
    accept: 'application/json',
  });
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw upstreamUnavailable();
  const body = (await res.json().catch(() => null)) as { preferred_username?: unknown } | null;
  return typeof body?.preferred_username === 'string' ? body.preferred_username : null;
}

export function parseRoles(roles: unknown): string[] {
  const list = Array.isArray(roles)
    ? roles
    : roles && typeof roles === 'object'
      ? Object.values(roles)
      : [];
  return list.filter((r): r is string => typeof r === 'string');
}
