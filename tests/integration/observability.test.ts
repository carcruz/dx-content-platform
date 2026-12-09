import { existsSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { composeLogs } from '../support/docker.js';
import { env, repoRoot } from '../support/env.js';

// Spec S11: docs/specs/S11-observability.md
// AC-S11-04 and AC-S11-09 (alert logic) are proven by promtool unit tests in
// monitoring/prometheus/tests/platform.test.yml; AC-S11-04 and AC-S11-08 also run
// live in observability.slow.test.ts (SLOW=1). AC-S11-06 is `make lint-monitoring`.

interface PromVector {
  metric: Record<string, string>;
  value: [number, string];
}

async function promQuery(query: string): Promise<PromVector[]> {
  const url = `${env.prometheusUrl}/api/v1/query?query=${encodeURIComponent(query)}`;
  const body = (await (await fetch(url)).json()) as { data: { result: PromVector[] } };
  return body.data.result;
}

async function grafana<T>(apiPath: string): Promise<{ status: number; body: T }> {
  const res = await fetch(`${env.grafanaUrl}${apiPath}`, {
    headers: { Authorization: env.grafanaAuth() },
  });
  return { status: res.status, body: (await res.json()) as T };
}

/** Value of one series from the frontend's own /api/metrics exposition. */
async function frontendCounter(name: string, labels: Record<string, string>): Promise<number> {
  const text = await (await fetch(`${env.frontendUrl}/api/metrics`)).text();
  const line = text
    .split('\n')
    .find(
      (l) =>
        l.startsWith(`${name}{`) &&
        Object.entries(labels).every(([k, v]) => l.includes(`${k}="${v}"`)),
    );
  return line ? Number(line.split(' ').at(-1)) : 0;
}

const POLL = { timeout: 90_000, interval: 3_000 };
const DASHBOARDS = ['platform-overview', 'api-red', 'containers'];
const PLATFORM_PROBES = ['cms_health', 'frontend_ready', 'home_page'];

const probeSucceeds = (probe: string, timeout = POLL.timeout) =>
  expect
    .poll(async () => (await promQuery(`probe_success{probe="${probe}"}`))[0]?.value[1], {
      ...POLL,
      timeout,
    })
    .toBe('1');

describe('S11 observability', () => {
  it('[AC-S11-01] every Prometheus target reports up == 1', { timeout: 100_000 }, async () => {
    await expect
      .poll(async () => {
        const res = await fetch(`${env.prometheusUrl}/api/v1/targets?state=active`);
        const { data } = (await res.json()) as {
          data: { activeTargets: { labels: Record<string, string>; health: string }[] };
        };
        return data.activeTargets
          .filter((t) => t.health !== 'up')
          .map((t) => `${t.labels.job} ${t.labels.instance}`);
      }, POLL)
      .toEqual([]);
    const jobs = new Set((await promQuery('up')).map((r) => r.metric.job));
    for (const job of ['prometheus', 'frontend', 'cadvisor', 'mysqld', 'blackbox']) {
      expect(jobs, `job ${job} is scraped`).toContain(job);
    }
  });

  it('[AC-S11-02] Grafana has the Prometheus datasource and every dashboard, found by UID', async () => {
    const ds = await grafana<{ uid: string; type: string }>('/api/datasources/uid/prometheus');
    expect(ds.status).toBe(200);
    expect(ds.body.type).toBe('prometheus');

    const search = await grafana<{ uid: string }[]>('/api/search?type=dash-db');
    const uids = search.body.map((d) => d.uid);
    expect(uids).toEqual(expect.arrayContaining(DASHBOARDS));

    const home = await grafana<{ dashboard: { uid: string } }>('/api/dashboards/home');
    expect(home.body.dashboard.uid).toBe('platform-overview');
  });

  it('[AC-S11-02] the Grafana API refuses requests without the .env admin credentials', async () => {
    const res = await fetch(`${env.grafanaUrl}/api/search`);
    expect(res.status).toBe(401);
  });

  for (const probe of PLATFORM_PROBES) {
    it(`[AC-S11-03] probe ${probe} succeeds`, { timeout: 100_000 }, () => probeSucceeds(probe));
  }

  // User-path probes need /api/v1 (S07) and seeded Drupal content (S02-S05). Like
  // scripts/smoke.sh (SMOKE_USER_PATHS=auto), each is expected to fail until the route it
  // targets exists; from then on it must pass.
  const built = (route: string) => existsSync(path.join(repoRoot, 'frontend/app/api/v1', route));
  const userPathProbes = [
    { probe: 'api_list', route: 'knowledge/route.ts', what: 'lists content' },
    {
      probe: 'api_restricted_guard',
      route: 'knowledge/[id]/route.ts',
      what: 'gets 401 for a restricted item as anonymous',
    },
  ];
  for (const { probe, route, what } of userPathProbes) {
    const live = built(route);
    (live ? it : it.fails)(`[AC-S11-03] probe ${probe} ${what}`, { timeout: 100_000 }, () =>
      probeSucceeds(probe, live ? POLL.timeout : 10_000),
    );
  }

  it('[AC-S11-05] requests increase http_requests_total for the route template and status', async () => {
    const labels = { route: '/api/health', method: 'GET', status: '200' };
    const before = await frontendCounter('http_requests_total', labels);
    for (let i = 0; i < 3; i++) await fetch(`${env.frontendUrl}/api/health`);
    expect(await frontendCounter('http_requests_total', labels)).toBe(before + 3);
    // And Prometheus scrapes it under the same labels.
    await expect
      .poll(
        async () =>
          Number(
            (
              await promQuery(
                'http_requests_total{job="frontend",route="/api/health",status="200"}',
              )
            )[0]?.value[1] ?? 0,
          ),
        POLL,
      )
      .toBeGreaterThanOrEqual(before + 3);
  });

  it('[AC-S11-05] the raw URL never becomes a label (low cardinality)', async () => {
    const text = await (await fetch(`${env.frontendUrl}/api/metrics`)).text();
    expect(text).not.toMatch(/route="[^"]*\?/);
  });

  it('[AC-S11-07] the frontend logs the X-Request-Id it receives and echoes it', async () => {
    const requestId = `it-${randomUUID()}`;
    const res = await fetch(`${env.frontendUrl}/api/health/ready`, {
      headers: { 'X-Request-Id': requestId },
    });
    expect(res.headers.get('x-request-id')).toBe(requestId);
    await expect.poll(() => composeLogs('frontend', '2m'), POLL).toContain(requestId);
  });

  // Needs the Drupal image (S02) to log %{X-Request-Id}i in its Apache access log.
  it.fails('[AC-S11-07] the same X-Request-Id appears in the cms log', async () => {
    const requestId = `it-${randomUUID()}`;
    await fetch(`${env.frontendUrl}/api/health/ready`, { headers: { 'X-Request-Id': requestId } });
    await expect
      .poll(() => composeLogs('cms', '2m'), { timeout: 10_000, interval: 1_000 })
      .toContain(requestId);
  });
});
