// Application metrics for Prometheus (spec S11, "Application metrics").
// Scraped at GET /api/metrics by the `frontend` job in monitoring/prometheus/prometheus.yml.
//
// HOW TO INSTRUMENT A ROUTE HANDLER (API lane, /api/v1):
//
//   // app/api/v1/knowledge/[id]/route.ts
//   import { withMetrics } from '@/lib/metrics';
//   export const GET = withMetrics('/api/v1/knowledge/[id]', async (req, ctx: RouteContext<'/api/v1/knowledge/[id]'>) => {
//     await connection();
//     ...
//     return Response.json(body);
//   });
//
//   - The first argument is the ROUTE TEMPLATE, never the raw URL: label cardinality stays bounded.
//   - The wrapper records http_requests_total / http_request_duration_seconds, writes one JSON
//     access-log line, and sets X-Request-Id on the response (see lib/request-id.ts).
//   - A thrown error is counted as status 500 and rethrown. Map expected errors to responses
//     (lib/api/errors.ts) inside the handler so the real status code is recorded.
//
//   Handlers that already have their own wrapper (lib/api/http.ts `handle`) record the
//   request with one call at the end instead:
//     recordHttpRequest('/api/v1/knowledge', request.method, response.status, seconds);
//
//   Upstream calls to Drupal:   const res = await trackUpstream('knowledge.list', () => fetch(url, { headers: { ...requestIdHeader() } }));
//   Auth events (S06):          recordAuthEvent('login_success');
//   Content writes (S08):       recordContentWrite('create', 'validation');
import { Counter, Histogram, Registry, collectDefaultMetrics } from 'prom-client';
import { logger } from './logger';
import { REQUEST_ID_HEADER, resolveRequestId, runWithRequestId } from './request-id';

export const AUTH_EVENTS = ['login_success', 'login_failure', 'logout', 'refresh_failure'] as const;
export type AuthEvent = (typeof AUTH_EVENTS)[number];
export const WRITE_OPERATIONS = ['create', 'update'] as const;
export type WriteOperation = (typeof WRITE_OPERATIONS)[number];
export const WRITE_RESULTS = ['ok', 'validation', 'forbidden', 'error'] as const;
export type WriteResult = (typeof WRITE_RESULTS)[number];

// Seconds. Covers fast cached reads (5 ms) to slow uploads (10 s); SlowApi alerts at p95 > 1 s.
const LATENCY_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

function createMetrics() {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });

  const httpRequests = new Counter({
    name: 'http_requests_total',
    help: 'HTTP requests handled, by route template, method and status code.',
    labelNames: ['route', 'method', 'status'] as const,
    registers: [registry],
  });
  const httpDuration = new Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP request duration in seconds, by route template and method.',
    labelNames: ['route', 'method'] as const,
    buckets: LATENCY_BUCKETS,
    registers: [registry],
  });
  const upstreamRequests = new Counter({
    name: 'upstream_requests_total',
    help: 'Requests from the BFF to upstream services, by operation and status code.',
    labelNames: ['target', 'operation', 'status'] as const,
    registers: [registry],
  });
  const upstreamDuration = new Histogram({
    name: 'upstream_request_duration_seconds',
    help: 'Upstream request duration in seconds, by target and operation.',
    labelNames: ['target', 'operation'] as const,
    buckets: LATENCY_BUCKETS,
    registers: [registry],
  });
  const authEvents = new Counter({
    name: 'auth_events_total',
    help: 'Authentication events in the BFF.',
    labelNames: ['event'] as const,
    registers: [registry],
  });
  const contentWrites = new Counter({
    name: 'content_writes_total',
    help: 'Knowledge Content create/update attempts, by result.',
    labelNames: ['operation', 'result'] as const,
    registers: [registry],
  });

  // Start known series at 0, so dashboards show 0 instead of "No data" and
  // rate()/increase() see the first event.
  for (const event of AUTH_EVENTS) authEvents.inc({ event }, 0);
  for (const operation of WRITE_OPERATIONS)
    for (const result of WRITE_RESULTS) contentWrites.inc({ operation, result }, 0);

  return {
    registry,
    httpRequests,
    httpDuration,
    upstreamRequests,
    upstreamDuration,
    authEvents,
    contentWrites,
  };
}

export type Metrics = ReturnType<typeof createMetrics>;

// One registry per process. Next.js may evaluate this module more than once (dev
// hot reload, separate route bundles), and prom-client throws on duplicate metric
// names, so the instance lives on globalThis under a process-wide symbol.
const GLOBAL_KEY = Symbol.for('dx-content-platform.metrics');
type GlobalWithMetrics = typeof globalThis & { [GLOBAL_KEY]?: Metrics };

export function getMetrics(): Metrics {
  const g = globalThis as GlobalWithMetrics;
  return (g[GLOBAL_KEY] ??= createMetrics());
}

/** Test helper: drop the singleton so each test starts from zero. */
export function resetMetricsForTests(): void {
  delete (globalThis as GlobalWithMetrics)[GLOBAL_KEY];
}

/** Prometheus text exposition of every metric. */
export async function renderMetrics(): Promise<{ body: string; contentType: string }> {
  const { registry } = getMetrics();
  return { body: await registry.metrics(), contentType: registry.contentType };
}

/** Records one handled request (RED). `route` is the route template. */
export function recordHttpRequest(
  route: string,
  method: string,
  status: number,
  seconds: number,
): void {
  const m = getMetrics();
  m.httpRequests.inc({ route, method, status: String(status) });
  m.httpDuration.observe({ route, method }, seconds);
}

type Handler<C> = (req: Request, ctx: C) => Response | Promise<Response>;

export interface WithMetricsOptions {
  /**
   * Log only failures (status >= 500) and requests that arrive with their own X-Request-Id
   * (someone is tracing them). For high-frequency probes such as health checks.
   */
  quiet?: boolean;
}

/** Returns `res` with the X-Request-Id header set, copying it if its headers are immutable. */
function withRequestIdHeader(res: Response, requestId: string): Response {
  try {
    res.headers.set(REQUEST_ID_HEADER, requestId);
    return res;
  } catch {
    const copy = new Response(res.body, res);
    copy.headers.set(REQUEST_ID_HEADER, requestId);
    return copy;
  }
}

/**
 * Wraps a route handler with RED metrics, a JSON access log line and X-Request-Id handling.
 * `route` must be the route template (e.g. `/api/v1/knowledge/[id]`).
 */
export function withMetrics<C = unknown>(
  route: string,
  handler: Handler<C>,
  options: WithMetricsOptions = {},
): (req: Request, ctx: C) => Promise<Response> {
  return (req, ctx) => {
    const requestId = resolveRequestId(req.headers);
    const traced = req.headers.get(REQUEST_ID_HEADER) === requestId;
    return runWithRequestId(requestId, async () => {
      const method = req.method;
      const started = performance.now();
      let status = 500;
      try {
        const res = await handler(req, ctx);
        status = res.status;
        return withRequestIdHeader(res, requestId);
      } catch (error) {
        logger.error('unhandled error in route handler', { route, method, error });
        throw error;
      } finally {
        const seconds = (performance.now() - started) / 1000;
        recordHttpRequest(route, method, status, seconds);
        if (!options.quiet || traced || status >= 500) {
          const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
          logger[level]('request', {
            route,
            method,
            path: new URL(req.url).pathname,
            status,
            durationMs: Math.round(seconds * 1000),
          });
        }
      }
    });
  };
}

/**
 * Times one upstream call and counts it by status code ("error" when no response arrived).
 * `operation` is a fixed name such as `knowledge.list`, never a URL.
 */
export async function trackUpstream(
  operation: string,
  call: () => Promise<Response>,
  target = 'drupal',
): Promise<Response> {
  const m = getMetrics();
  const end = m.upstreamDuration.startTimer({ target, operation });
  let status = 'error';
  try {
    const res = await call();
    status = String(res.status);
    return res;
  } finally {
    end();
    m.upstreamRequests.inc({ target, operation, status });
  }
}

export function recordAuthEvent(event: AuthEvent): void {
  getMetrics().authEvents.inc({ event });
}

export function recordContentWrite(operation: WriteOperation, result: WriteResult): void {
  getMetrics().contentWrites.inc({ operation, result });
}
