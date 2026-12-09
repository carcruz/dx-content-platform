// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getMetrics,
  recordAuthEvent,
  recordContentWrite,
  recordHttpRequest,
  renderMetrics,
  resetMetricsForTests,
  trackUpstream,
  withMetrics,
} from './metrics';
import { currentRequestId } from './request-id';
import { drupalFetch, upstreamOperation } from './api/drupal';

const value = async (name: string, labels: Record<string, string>): Promise<number> => {
  const metric = (await getMetrics().registry.getSingleMetric(name)?.get()) ?? { values: [] };
  const match = metric.values.find((v) =>
    Object.entries(labels).every(([k, l]) => String(v.labels[k]) === l),
  );
  return match?.value ?? 0;
};

describe('metrics (S11)', () => {
  beforeEach(() => {
    resetMetricsForTests();
    vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  });
  afterEach(() => vi.restoreAllMocks());

  it('is a process-wide singleton, so module reloads do not re-register metrics', () => {
    expect(getMetrics()).toBe(getMetrics());
    expect(getMetrics().registry.getSingleMetric('http_requests_total')).toBeDefined();
  });

  it('[AC-S11-05] withMetrics counts requests by route template, method and status', async () => {
    const handler = withMetrics('/api/v1/knowledge/[id]', async () =>
      Response.json({ error: 'nope' }, { status: 404 }),
    );
    await handler(new Request('http://x/api/v1/knowledge/abc'), {});
    await handler(new Request('http://x/api/v1/knowledge/def'), {});
    expect(
      await value('http_requests_total', {
        route: '/api/v1/knowledge/[id]',
        method: 'GET',
        status: '404',
      }),
    ).toBe(2);
    // Raw URLs never become labels.
    const text = (await renderMetrics()).body;
    expect(text).not.toContain('/api/v1/knowledge/abc');
    expect(text).toContain('http_request_duration_seconds_bucket');
  });

  it('recordHttpRequest records a request handled by another wrapper', async () => {
    recordHttpRequest('/api/v1/knowledge', 'GET', 200, 0.02);
    expect(await value('http_requests_total', { route: '/api/v1/knowledge', status: '200' })).toBe(
      1,
    );
  });

  it('counts a thrown error as 500 and rethrows it', async () => {
    const handler = withMetrics('/boom', async () => {
      throw new Error('kaboom');
    });
    await expect(handler(new Request('http://x/boom'), {})).rejects.toThrow('kaboom');
    expect(await value('http_requests_total', { route: '/boom', status: '500' })).toBe(1);
  });

  it('reuses a safe incoming X-Request-Id and exposes it to the handler', async () => {
    let seen: string | undefined;
    const handler = withMetrics('/r', async () => {
      seen = currentRequestId();
      return new Response('ok');
    });
    const res = await handler(
      new Request('http://x/r', { headers: { 'X-Request-Id': 'abc-123' } }),
      {},
    );
    expect(seen).toBe('abc-123');
    expect(res.headers.get('x-request-id')).toBe('abc-123');
  });

  it('replaces an unsafe X-Request-Id with a generated UUID', async () => {
    const handler = withMetrics('/r', async () => new Response('ok'));
    const res = await handler(
      new Request('http://x/r', { headers: { 'X-Request-Id': 'bad"id\\n{}' } }),
      {},
    );
    expect(res.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('sets X-Request-Id even when the handler returns a response with immutable headers', async () => {
    const immutable = Response.redirect('http://x/elsewhere', 302);
    const res = await withMetrics('/r', async () => immutable)(new Request('http://x/r'), {});
    expect(res.status).toBe(302);
    expect(res.headers.get('x-request-id')).toBeTruthy();
  });

  it('writes one JSON access log line with the request ID', async () => {
    const out = vi.mocked(process.stdout.write);
    await withMetrics('/r', async () => new Response('ok'))(
      new Request('http://x/r', { headers: { 'X-Request-Id': 'req-1' } }),
      {},
    );
    const line = JSON.parse(String(out.mock.calls.at(-1)?.[0]));
    expect(line).toMatchObject({
      level: 'info',
      service: 'frontend',
      requestId: 'req-1',
      route: '/r',
      status: 200,
    });
  });

  it('quiet routes still log a request that carries its own X-Request-Id', async () => {
    const out = vi.mocked(process.stdout.write);
    await withMetrics('/api/health', async () => new Response('ok'), { quiet: true })(
      new Request('http://x/api/health', { headers: { 'X-Request-Id': 'trace-me' } }),
      {},
    );
    expect(String(out.mock.calls.at(-1)?.[0])).toContain('"requestId":"trace-me"');
  });

  it('quiet routes log only server errors', async () => {
    const out = vi.mocked(process.stdout.write);
    await withMetrics('/api/health', async () => new Response('ok'), { quiet: true })(
      new Request('http://x/api/health'),
      {},
    );
    expect(out).not.toHaveBeenCalled();
  });

  it('trackUpstream counts upstream calls by status, and network failures as "error"', async () => {
    await trackUpstream('knowledge.list', async () => new Response(null, { status: 200 }));
    await expect(
      trackUpstream('knowledge.list', async () => {
        throw new TypeError('fetch failed');
      }),
    ).rejects.toThrow();
    expect(
      await value('upstream_requests_total', { operation: 'knowledge.list', status: '200' }),
    ).toBe(1);
    expect(
      await value('upstream_requests_total', { operation: 'knowledge.list', status: 'error' }),
    ).toBe(1);
  });

  it('every Drupal call is counted under a bounded operation label', async () => {
    expect(upstreamOperation('/jsonapi/node/knowledge_content/0b1c?include=x')).toBe(
      'jsonapi.node.knowledge_content',
    );
    expect(upstreamOperation('/jsonapi/taxonomy_term/tags?filter[name]=a')).toBe(
      'jsonapi.taxonomy_term.tags',
    );
    expect(upstreamOperation('/system/files/2026-12/report.pdf')).toBe('files.private');
    expect(upstreamOperation('/oauth/userinfo')).toBe('oauth.userinfo');
    expect(upstreamOperation('/health')).toBe('other');

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 404 })),
    );
    try {
      await drupalFetch('/jsonapi/node/knowledge_content/abc');
    } finally {
      vi.unstubAllGlobals();
    }
    expect(
      await value('upstream_requests_total', {
        operation: 'jsonapi.node.knowledge_content',
        status: '404',
      }),
    ).toBe(1);
  });

  it('auth and content-write counters start at zero and increment', async () => {
    expect(await value('auth_events_total', { event: 'login_failure' })).toBe(0);
    recordAuthEvent('login_failure');
    recordContentWrite('create', 'validation');
    expect(await value('auth_events_total', { event: 'login_failure' })).toBe(1);
    expect(await value('content_writes_total', { operation: 'create', result: 'validation' })).toBe(
      1,
    );
  });
});
