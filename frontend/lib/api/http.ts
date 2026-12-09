// Shared plumbing for every /api/v1 route handler: request id, auth resolution,
// caching headers, the one error shape and one JSON log line per request.
import { recordHttpRequest } from '@/lib/metrics';
import { logUser, resolveAuth } from './auth';
import { requestIdFrom, runWithContext } from './context';
import { toApiError } from './errors';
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

/** Wraps a handler body. `route` is the route pattern, e.g. `/api/v1/knowledge/[id]`. */
export async function handle(
  request: Request,
  route: string,
  fn: (ctx: HandlerContext) => Promise<Response>,
): Promise<Response> {
  const started = performance.now();
  const requestId = requestIdFrom(request.headers);
  let auth: Auth = { kind: 'anonymous' };
  let response: Response;
  let failure: unknown;
  try {
    response = await runWithContext({ requestId }, async () => {
      auth = await resolveAuth(request);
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
