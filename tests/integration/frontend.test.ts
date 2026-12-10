import { execFileSync } from 'node:child_process';
import { afterAll, describe, expect, it } from 'vitest';
import { composeConfig, composePs } from '../support/docker.js';
import { env, repoRoot } from '../support/env.js';

// Spec S09: docs/specs/S09-frontend-browse.md (AC-S09-10, AC-S09-11).

const docker = (...args: string[]): string =>
  execFileSync('docker', args, { cwd: repoRoot, encoding: 'utf8' }).trim();

/** "226MB" / "1.2GB" (docker image ls) → megabytes. */
const toMb = (size: string): number => {
  const match = /^([\d.]+)\s*([kMG]?B)$/.exec(size);
  if (!match) throw new Error(`Unrecognised size ${size}`);
  const factor = { B: 1e-6, kB: 1e-3, MB: 1, GB: 1e3 }[match[2] as 'B' | 'kB' | 'MB' | 'GB'];
  return Number(match[1]) * factor;
};

async function waitForHealthy(service: string, timeoutMs = 90_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (composePs().find((s) => s.Service === service)?.Health === 'healthy') return;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error(`${service} not healthy after ${timeoutMs}ms`);
}

describe('S09 frontend', () => {
  const image = composeConfig().services.frontend as unknown as { image: string };

  it('[AC-S09-10] the frontend image is under 250 MB and runs as a non-root user', () => {
    const size = docker('image', 'ls', image.image, '--format', '{{.Size}}');
    expect(toMb(size)).toBeLessThan(250);
    const user = docker('image', 'inspect', image.image, '--format', '{{.Config.User}}');
    expect(user).not.toBe('');
    expect(['root', '0']).not.toContain(user);
  });

  describe('with the CMS stopped', () => {
    // In mock mode pages never call the CMS, so an outage cannot affect them.
    const mock = process.env.API_MOCK === '1';

    afterAll(async () => {
      if (mock) return;
      docker('compose', 'start', 'cms');
      await waitForHealthy('cms');
    });

    it.skipIf(mock)(
      '[AC-S09-11] the listing renders the error page with HTTP 503 and no stack trace',
      async () => {
        docker('compose', 'stop', 'cms');
        // The proxy caches the CMS health probe for 2s (D20). Wait it out, so the page is
        // asked for once the outage is known, not in the window where a cached probe still
        // says healthy (that window answers 500, as D20 records).
        await new Promise((resolve) => setTimeout(resolve, 2_500));
        const started = Date.now();
        const res = await fetch(`${env.frontendUrl}/`, { signal: AbortSignal.timeout(10_000) });
        const html = await res.text();
        expect(res.status).toBe(503);
        expect(Date.now() - started).toBeLessThan(5_000);
        expect(html).toContain('Content is temporarily unavailable');
        expect(html).not.toMatch(/\bat \S+ \(|node_modules|Error:/);
      },
      60_000,
    );
  });
});
