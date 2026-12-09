import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { composePs } from '../support/docker.js';
import { repoRoot } from '../support/env.js';
import { seed } from '../support/seed.js';
import { cmsExec, cmsGet, compose, drush, waitForCmsHealthy } from './cms-support.js';

// Spec S02: docs/specs/S02-cms-image-install.md
describe('S02 CMS image and install', () => {
  it('[AC-S02-01] cms is healthy with Drupal installed from config/sync', () => {
    const cms = composePs().find((s) => s.Service === 'cms');
    expect(cms?.Health).toBe('healthy');
    const status = JSON.parse(drush('status', '--format=json')) as Record<string, string>;
    expect(status.bootstrap).toBe('Successful');
    expect(status['install-profile']).toBe('minimal');
    expect(drush('config:get', 'system.site', 'uuid', '--format=string').trim()).toBe(
      readFileSync(path.join(repoRoot, 'cms/config/sync/system.site.yml'), 'utf8').match(
        /^uuid: (.+)$/m,
      )?.[1],
    );
  });

  it('[AC-S02-03] active config equals config/sync after install', () => {
    // drush prints "No differences between DB and sync directory." on stderr.
    const out = execFileSync(
      'docker',
      ['compose', 'exec', '-T', 'cms', 'sh', '-c', 'drush config:status --format=list 2>&1'],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    expect(out).toMatch(/No differences/);
  });

  it('[AC-S02-04] Apache runs as a non-root user', () => {
    expect(cmsExec('id', '-u').trim()).not.toBe('0');
    const users = compose('top', 'cms')
      .split('\n')
      .filter((l) => /apache2/.test(l))
      .map((l) => l.trim().split(/\s+/)[0]);
    expect(users.length).toBeGreaterThan(0);
    expect(users.filter((u) => u === 'root' || u === '0')).toEqual([]);
  });

  it('[AC-S02-05] the image has no Composer, dev dependencies or compilers', () => {
    const out = cmsExec(
      'sh',
      '-c',
      'for b in composer gcc g++ make autoconf phpize-deps; do command -v $b; done; ' +
        'ls vendor/phpunit vendor/drupal/coder vendor/squizlabs 2>/dev/null; true',
    );
    expect(out.trim()).toBe('');
  });

  it('[AC-S02-06] GET /health returns 200 with checks.database = "ok"', async () => {
    const res = await cmsGet('/health');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toMatch(/no-store/);
    expect(JSON.parse(res.text)).toEqual({ status: 'ok', checks: { database: 'ok' } });
  });

  it('[AC-S02-06] GET /health returns 503 while the database is stopped', async () => {
    compose('stop', 'db');
    try {
      const res = await cmsGet('/health');
      expect(res.status).toBe(503);
      expect(JSON.parse(res.text)).toMatchObject({ checks: { database: 'error' } });
    } finally {
      compose('start', 'db');
      execFileSync('docker', ['compose', 'up', '-d', '--wait', 'db'], {
        cwd: repoRoot,
        stdio: 'ignore',
      });
    }
    await waitForCmsHealthy();
    expect((await cmsGet('/health')).status).toBe(200);
  }, 240_000);

  it('[AC-S02-07] the vendor layer is built from the lockfile before any app code is copied', () => {
    // Layer order is what makes a custom-module change reuse the cached vendor layer.
    const dockerfile = readFileSync(path.join(repoRoot, 'cms/Dockerfile'), 'utf8');
    const vendorStage = dockerfile.slice(dockerfile.indexOf('AS vendor'));
    const manifests = vendorStage.indexOf('COPY composer.json composer.lock');
    const install = vendorStage.indexOf('composer install --no-dev');
    const appCode = vendorStage.indexOf('COPY web/');
    expect(manifests).toBeGreaterThan(-1);
    expect(manifests).toBeLessThan(install);
    expect(install).toBeLessThan(appCode);
  });

  it('[AC-S02-08] hadolint passes on cms/Dockerfile', () => {
    const dockerfile = readFileSync(path.join(repoRoot, 'cms/Dockerfile'));
    // Throws (non-zero exit) on any finding.
    execFileSync('docker', ['run', '--rm', '-i', 'hadolint/hadolint:v2.14.0'], {
      input: dockerfile,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  }, 120_000);

  it('[AC-S02-09] the CMS login page works for admin', async () => {
    const page = await cmsGet('/user/login');
    expect(page.status).toBe(200);
    expect(page.text).toMatch(/name="name"/);
    const uid = drush(
      'php:eval',
      'echo \\Drupal::service("user.auth")->authenticate("admin", getenv("DRUPAL_ADMIN_PASSWORD"));',
    ).trim();
    expect(uid).toBe('1');
  });

  it('[AC-S02-02] a restart runs drush deploy, not a reinstall, and keeps content', async () => {
    const before = drush('sql:query', 'SELECT COUNT(*) FROM node').trim();
    const since = new Date().toISOString();
    compose('restart', 'cms');
    await waitForCmsHealthy();
    const logs = compose('logs', '--no-color', '--since', since, 'cms');
    expect(logs).toMatch(/running drush deploy/);
    expect(logs).not.toMatch(/installing from config\/sync/);
    expect(drush('sql:query', 'SELECT COUNT(*) FROM node').trim()).toBe(before);
    expect(Number(before)).toBeGreaterThanOrEqual(seed.items.length);
  }, 240_000);
});
