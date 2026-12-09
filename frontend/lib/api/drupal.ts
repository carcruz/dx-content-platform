// Typed client for Drupal JSON:API inside the Compose network. Internal to lib/api.
// Every call: bounded by a timeout, forwards X-Request-Id, passes the caller's bearer
// token through unchanged (Drupal decides access), and turns network failures into
// 503 upstream_unavailable.
import { cmsInternalUrl, upstreamTimeoutMs } from './config';
import { currentRequestId } from './context';
import { upstreamUnavailable, UpstreamError } from './errors';
import type { JsonApiDocument } from './jsonapi';
import type { Auth } from './types';

export interface DrupalFetchOptions {
  auth?: Auth;
  accept?: string;
  signal?: AbortSignal;
}

function headersFor(opts: DrupalFetchOptions): Headers {
  const headers = new Headers({ Accept: opts.accept ?? 'application/vnd.api+json' });
  const requestId = currentRequestId();
  if (requestId) headers.set('X-Request-Id', requestId);
  if (opts.auth?.kind === 'bearer') headers.set('Authorization', `Bearer ${opts.auth.token}`);
  return headers;
}

/** Raw request to Drupal. Resolves on any HTTP status; rejects with 503 if unreachable. */
export async function drupalFetch(path: string, opts: DrupalFetchOptions = {}): Promise<Response> {
  try {
    return await fetch(new URL(path, cmsInternalUrl()), {
      headers: headersFor(opts),
      signal: opts.signal ?? AbortSignal.timeout(upstreamTimeoutMs()),
      cache: 'no-store',
      redirect: 'manual',
    });
  } catch {
    // DNS failure, connection refused, reset, timeout or abort: the CMS is not usable.
    throw upstreamUnavailable();
  }
}

/** GET a JSON:API document. Non-2xx answers reject with UpstreamError (raw status + body). */
export async function jsonApiGet<D>(path: string, auth?: Auth): Promise<JsonApiDocument<D>> {
  const signal = AbortSignal.timeout(upstreamTimeoutMs());
  const res = await drupalFetch(path, { auth, signal });
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    if (res.ok) throw upstreamUnavailable();
    body = null;
  }
  if (!res.ok) throw new UpstreamError(res.status, body);
  return body as JsonApiDocument<D>;
}
