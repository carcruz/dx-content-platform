// Typed client for Drupal JSON:API inside the Compose network. Internal to lib/api.
// Every call: bounded by a timeout, forwards X-Request-Id, passes the caller's bearer
// token through unchanged (Drupal decides access), and turns network failures into
// 503 upstream_unavailable.
import { cmsInternalUrl, upstreamTimeoutMs } from './config';
import { trackUpstream } from '@/lib/metrics';
import { currentRequestId } from '@/lib/request-id';
import { upstreamUnavailable, UpstreamError } from './errors';
import type { JsonApiDocument } from './jsonapi';
import type { Auth } from './types';

export interface DrupalFetchOptions {
  auth?: Auth;
  accept?: string;
  signal?: AbortSignal;
  /** Defaults to GET. Writes always carry the caller's own token, never elevated ones. */
  method?: 'GET' | 'POST' | 'PATCH';
  body?: BodyInit;
  headers?: Record<string, string>;
}

function headersFor(opts: DrupalFetchOptions): Headers {
  const headers = new Headers({ Accept: opts.accept ?? 'application/vnd.api+json' });
  const requestId = currentRequestId();
  if (requestId) headers.set('X-Request-Id', requestId);
  if (opts.auth?.kind === 'bearer') headers.set('Authorization', `Bearer ${opts.auth.token}`);
  for (const [name, value] of Object.entries(opts.headers ?? {})) headers.set(name, value);
  return headers;
}

/**
 * Metric label for a Drupal path, from a fixed set so label values stay bounded:
 * `/jsonapi/node/knowledge_content/<uuid>` is `jsonapi.node.knowledge_content`.
 */
export function upstreamOperation(path: string): string {
  const segments = new URL(path, 'http://cms').pathname.split('/').filter(Boolean);
  if (segments[0] === 'jsonapi' && segments.length >= 3) return segments.slice(0, 3).join('.');
  if (segments[0] === 'system' && segments[1] === 'files') return 'files.private';
  if (segments[0] === 'oauth' && segments[1]) return `oauth.${segments[1]}`;
  return 'other';
}

/** Raw request to Drupal. Resolves on any HTTP status; rejects with 503 if unreachable. */
export async function drupalFetch(path: string, opts: DrupalFetchOptions = {}): Promise<Response> {
  try {
    return await trackUpstream(upstreamOperation(path), () =>
      fetch(new URL(path, cmsInternalUrl()), {
        method: opts.method ?? 'GET',
        body: opts.body,
        headers: headersFor(opts),
        signal: opts.signal ?? AbortSignal.timeout(upstreamTimeoutMs()),
        cache: 'no-store',
        redirect: 'manual',
      }),
    );
  } catch {
    // DNS failure, connection refused, reset, timeout or abort: the CMS is not usable.
    throw upstreamUnavailable();
  }
}

/** GET a JSON:API document. Non-2xx answers reject with UpstreamError (raw status + body). */
export function jsonApiGet<D>(path: string, auth?: Auth): Promise<JsonApiDocument<D>> {
  return jsonApiRequest<D>(path, { auth });
}

/** Any JSON:API request. Non-2xx answers reject with UpstreamError (raw status + body). */
export async function jsonApiRequest<D>(
  path: string,
  opts: Omit<DrupalFetchOptions, 'signal'>,
): Promise<JsonApiDocument<D>> {
  const signal = AbortSignal.timeout(upstreamTimeoutMs());
  const res = await drupalFetch(path, { ...opts, signal });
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
