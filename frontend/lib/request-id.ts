// Request correlation (spec S11, "Logging").
//
// Every request handled by `withMetrics` (lib/metrics.ts) or by the /api/v1 wrapper
// (lib/api/http.ts) runs inside a request context that carries its X-Request-Id: the
// incoming header if the caller sent a safe one, otherwise a fresh UUID. Code deeper in
// the call stack (the logger, the Drupal client) reads it without threading it through
// every function signature, so the content functions keep the signatures pages use.
//
// Upstream usage:
//   await fetch(url, { headers: { ...requestIdHeader(), Accept: 'application/vnd.api+json' } });
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

export const REQUEST_ID_HEADER = 'x-request-id';

// Accept caller-provided IDs only if they are short and log-safe (no injection
// of newlines or JSON into log lines).
const SAFE_ID = /^[A-Za-z0-9._:-]{1,128}$/;

interface RequestContext {
  requestId: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

/** The incoming X-Request-Id if it is safe to reuse, otherwise a new UUID. */
export function resolveRequestId(headers: Headers): string {
  const incoming = headers.get(REQUEST_ID_HEADER)?.trim();
  return incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
}

/** Runs `fn` with `requestId` as the current request's ID. */
export function runWithRequestId<T>(requestId: string, fn: () => T): T {
  return storage.run({ requestId }, fn);
}

/** The current request's ID, or undefined outside a request context. */
export function currentRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}

/** Header object to spread into upstream fetch calls so Drupal logs the same ID. */
export function requestIdHeader(): Record<string, string> {
  const id = currentRequestId();
  return id ? { 'X-Request-Id': id } : {};
}
