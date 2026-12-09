// Shared plumbing for every /api/v1 route handler: request id, auth resolution,
// caching headers, the one error shape and one JSON log line per request.
import { recordHttpRequest } from '@/lib/metrics';
import { resolveRequestId, runWithRequestId } from '@/lib/request-id';
import { logUser, resolveAuth } from './auth';
import { ApiError, toApiError } from './errors';
import type { Auth } from './types';

export interface HandlerContext {
  request: Request;
  url: URL;
  auth: Auth;
  requestId: string;
}

/** AC-S07-10: shared caches may keep anonymous answers briefly, never authenticated ones. */
export function cacheHeaders(auth: Auth): Record<string, string> {
  return auth.kind === 'anonymous'
    ? { 'Cache-Control': 'public, max-age=60', Vary: 'Cookie, Authorization' }
    : { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' };
}

/** 200 JSON with the caching policy for this caller. */
export const ok = (body: unknown, auth: Auth): Response =>
  Response.json(body, { headers: cacheHeaders(auth) });

function log(entry: Record<string, unknown>): void {
  // stdout, one line, machine-readable (S11 ships these to the log pipeline).
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...entry }));
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** The frontend's own origin, the only one allowed to send cookie-authenticated writes. */
export const ownOrigin = (): string | null => {
  try {
    return new URL(process.env.FRONTEND_PUBLIC_URL ?? '').origin;
  } catch {
    return null;
  }
};

/**
 * CSRF defence (S06, AC-S06-05): a state-changing request that relies on the session
 * cookie must come from our own origin. Browsers always send `Origin` on such requests;
 * a missing one is refused too. Bearer requests carry no ambient credential: no check.
 */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get('origin');
  if (!origin || origin !== ownOrigin()) {
    throw new ApiError(403, 'forbidden', 'Cross-origin request refused.');
  }
}

export interface HandleOptions {
  /**
   * Login and logout must work with a stale cookie, so an unusable session is treated as
   * anonymous there. Everywhere else it is a 401 that clears the cookie (S06).
   */
  tolerateInvalidSession?: boolean;
}

/** Wraps a handler body. `route` is the route pattern, e.g. `/api/v1/knowledge/[id]`. */
export async function handle(
  request: Request,
  route: string,
  fn: (ctx: HandlerContext) => Promise<Response>,
  options: HandleOptions = {},
): Promise<Response> {
  const started = performance.now();
  const requestId = resolveRequestId(request.headers);
  let auth: Auth = { kind: 'anonymous' };
  let setCookie: string | undefined;
  let response: Response;
  let failure: unknown;
  try {
    response = await runWithRequestId(requestId, async () => {
      const resolved = await resolveAuth(request);
      auth = resolved.auth;
      setCookie = resolved.setCookie;
      if (resolved.sessionInvalid && !options.tolerateInvalidSession) {
        throw new ApiError(
          401,
          'authentication_required',
          'Your session has expired. Sign in again.',
        );
      }
      if (auth.kind === 'bearer' && auth.session && !SAFE_METHODS.has(request.method)) {
        assertSameOrigin(request);
      }
      return fn({ request, url: new URL(request.url), auth, requestId });
    });
  } catch (err) {
    failure = err;
    const apiError = toApiError(err);
    response = Response.json(apiError.toBody(), {
      status: apiError.status,
      headers: { 'Cache-Control': 'no-store', Vary: 'Cookie, Authorization' },
    });
  }
  response.headers.set('X-Request-Id', requestId);
  // A handler that manages the cookie itself (login, logout) has the last word.
  if (setCookie && !response.headers.has('set-cookie'))
    response.headers.append('Set-Cookie', setCookie);
  const status = response.status;
  log({
    level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
    requestId,
    method: request.method,
    route,
    status,
    durationMs: Math.round(performance.now() - started),
    user: logUser(auth),
    ...(status >= 500 && failure instanceof Error && failure.name !== 'ApiError'
      ? { err: failure.message }
      : {}),
  });
  recordHttpRequest(route, request.method, status, (performance.now() - started) / 1000);
  return response;
}
