import { AsyncLocalStorage } from 'node:async_hooks';

// Per-request context, so the content API keeps its fixed signatures (pages call it
// too) while the Drupal client can still forward the caller's X-Request-Id.

export interface RequestContext {
  requestId: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

export const runWithContext = <T>(ctx: RequestContext, fn: () => T): T => storage.run(ctx, fn);

export const currentRequestId = (): string | undefined => storage.getStore()?.requestId;

const SAFE_ID = /^[A-Za-z0-9._:-]{1,128}$/;

/** The caller's X-Request-Id if it is safe to echo and forward, otherwise a new UUID. */
export function requestIdFrom(headers: Headers): string {
  const sent = headers.get('x-request-id')?.trim();
  return sent && SAFE_ID.test(sent) ? sent : crypto.randomUUID();
}
