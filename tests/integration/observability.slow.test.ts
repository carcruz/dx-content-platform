import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { env, repoRoot } from '../support/env.js';

// Spec S11, slow live checks (@slow). They stop and restart services, so they are
// opt-in: `SLOW=1 npm --prefix tests run test:integration -- observability.slow`.
// The alert logic itself is also unit-tested with promtool (monitoring/prometheus/tests).

const compose = (...args: string[]) =>
  execFileSync('docker', ['compose', ...args], { cwd: repoRoot, encoding: 'utf8', stdio: 'pipe' });

async function firingAlerts(): Promise<string[]> {
  const res = await fetch(`${env.prometheusUrl}/api/v1/alerts`);
  const { data } = (await res.json()) as {
    data: { alerts: { state: string; labels: Record<string, string> }[] };
  };
  return data.alerts
    .filter((a) => a.state === 'firing')
    .map((a) => `${a.labels.alertname}:${a.labels.probe ?? a.labels.job}`);
}

const grafana = (apiPath: string, init: RequestInit = {}) =>
  fetch(`${env.grafanaUrl}${apiPath}`, {
    ...init,
    headers: { Authorization: env.grafanaAuth(), 'Content-Type': 'application/json' },
  });

describe.skipIf(!process.env.SLOW)('@slow S11 observability, live', () => {
  it(
    '[AC-S11-04] stopping cms fires ProbeFailed within 2 minutes, and starting it clears it',
    { timeout: 6 * 60_000 },
    async () => {
      compose('stop', 'cms');
      try {
        await expect
          .poll(firingAlerts, { timeout: 2 * 60_000, interval: 5_000 })
          .toContain('ProbeFailed:cms_health');
      } finally {
        compose('start', 'cms');
      }
      await expect
        .poll(firingAlerts, { timeout: 3 * 60_000, interval: 5_000 })
        .not.toContain('ProbeFailed:cms_health');
    },
  );

  it(
    '[AC-S11-08] Prometheus and Grafana data survive docker compose down && up',
    { timeout: 10 * 60_000 },
    async () => {
      // A sample written before the restart must still be queryable afterwards.
      const before = Math.floor(Date.now() / 1000) - 60;
      const q = async () => {
        const url = `${env.prometheusUrl}/api/v1/query?query=${encodeURIComponent('up{job="prometheus"}')}&time=${before}`;
        const body = (await (await fetch(url)).json()) as { data: { result: unknown[] } };
        return body.data.result.length;
      };
      expect(await q()).toBe(1);
      // Grafana state lives in its SQLite DB on the grafana-data volume: write an annotation.
      const tag = `persist-${Date.now()}`;
      const created = await grafana('/api/annotations', {
        method: 'POST',
        body: JSON.stringify({ text: 'AC-S11-08 persistence check', tags: [tag] }),
      });
      expect(created.status).toBe(200);
      compose('down');
      compose('up', '-d', '--wait');
      await expect.poll(q, { timeout: 60_000, interval: 2_000 }).toBe(1);
      const found = (await (await grafana(`/api/annotations?tags=${tag}`)).json()) as unknown[];
      expect(found).toHaveLength(1);
    },
  );
});
