import { env, type Role, type SignedInRole } from './env.js';

// Clients for the two channels in the access matrix (spec S05):
//   api-v1  -> the BFF at /api/v1 (cookie session, or bearer passthrough)
//   jsonapi -> Drupal JSON:API directly with a bearer token (proves enforcement without the BFF)

export interface Response<T = unknown> {
  status: number;
  headers: Headers;
  body: T;
}

const parse = async (res: globalThis.Response): Promise<unknown> => {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
};

const sessionCookies = new Map<SignedInRole, string>();

/** Logs in through the BFF (spec S06) and caches the session cookie per role. */
export async function login(role: SignedInRole): Promise<string> {
  const cached = sessionCookies.get(role);
  if (cached) return cached;
  const res = await fetch(`${env.frontendUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: env.frontendOrigin },
    body: JSON.stringify(env.credentials(role)),
  });
  if (res.status !== 200) throw new Error(`login(${role}) failed with ${res.status}`);
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');
  sessionCookies.set(role, cookie);
  return cookie;
}

export function clearSessions(): void {
  sessionCookies.clear();
}

interface RequestOptions {
  as?: Role;
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

/** Calls /api/v1 on the BFF as the given role (cookie session). */
export async function api<T = unknown>(
  path: string,
  opts: RequestOptions = {},
): Promise<Response<T>> {
  const headers: Record<string, string> = { Accept: 'application/json', ...opts.headers };
  if (opts.as && opts.as !== 'anonymous') headers.Cookie = await login(opts.as);
  if (opts.method && opts.method !== 'GET') headers.Origin ??= env.frontendOrigin;
  if (opts.body !== undefined && !(opts.body instanceof FormData)) {
    headers['Content-Type'] ??= 'application/json';
  }
  const res = await fetch(`${env.frontendUrl}/api/v1${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body:
      opts.body === undefined
        ? undefined
        : opts.body instanceof FormData || typeof opts.body === 'string'
          ? opts.body
          : JSON.stringify(opts.body),
  });
  return { status: res.status, headers: res.headers, body: (await parse(res)) as T };
}

const tokens = new Map<string, string>();

/** Gets a Drupal access token with the password grant, directly from the CMS. */
export async function drupalToken(
  role: SignedInRole,
  client: 'bff' | 'other' = 'other',
): Promise<string> {
  const key = `${client}:${role}`;
  const cached = tokens.get(key);
  if (cached) return cached;
  const { id, secret } = env.oauthClient(client);
  const { username, password } = env.credentials(role);
  const res = await fetch(`${env.cmsUrl}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: id,
      client_secret: secret,
      username,
      password,
    }),
  });
  const body = (await parse(res)) as { access_token?: string };
  if (res.status !== 200 || !body.access_token) {
    throw new Error(`drupalToken(${role}) failed with ${res.status}`);
  }
  tokens.set(key, body.access_token);
  return body.access_token;
}

/** Calls Drupal JSON:API directly as the given role (bearer token). */
export async function jsonapi<T = unknown>(
  path: string,
  opts: RequestOptions = {},
): Promise<Response<T>> {
  const headers: Record<string, string> = { Accept: 'application/vnd.api+json', ...opts.headers };
  if (opts.as && opts.as !== 'anonymous')
    headers.Authorization = `Bearer ${await drupalToken(opts.as)}`;
  if (opts.body !== undefined) headers['Content-Type'] ??= 'application/vnd.api+json';
  const res = await fetch(`${env.cmsUrl}/jsonapi${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  return { status: res.status, headers: res.headers, body: (await parse(res)) as T };
}
