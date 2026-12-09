import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { env, repoRoot } from '../support/env.js';
import { compose } from './cms-support.js';

// CMS checks that run in the dev tooling image (cms/Dockerfile, target "dev")
// or inspect the built runtime image. They need Docker but not the HTTP stack.
const DEV_IMAGE = 'dx-content-platform-cms-dev:test';
const run = (cmd: string, args: string[]): string =>
  execFileSync(cmd, args, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const devRun = (...args: string[]): string =>
  run('docker', [
    'run',
    '--rm',
    '-v',
    `${path.join(repoRoot, 'cms/web/modules/custom')}:/var/www/html/web/modules/custom:ro`,
    DEV_IMAGE,
    ...args,
  ]);

describe('CMS static and image checks', () => {
  it('builds the dev tooling image', () => {
    run('docker', ['build', '-q', '--target', 'dev', '-t', DEV_IMAGE, 'cms']);
  }, 900_000);

  it('[AC-S05-08] custom modules pass phpcs (Drupal and DrupalPractice)', () => {
    // Throws on any finding (non-zero exit).
    devRun('phpcs', '--report=summary');
  }, 120_000);

  it('[AC-S05-07] knowledge_access kernel tests pass', () => {
    expect(devRun('phpunit', '-c', 'phpunit.xml.dist')).toMatch(/OK \(\d+ tests/);
  }, 300_000);

  it('[AC-S06-09] OAuth keys and client secrets are not in the image or in git', () => {
    const image = JSON.parse(compose('config', '--format', 'json')).services.cms.image as string;
    const inImage = run('docker', [
      'run',
      '--rm',
      '--entrypoint',
      'sh',
      image,
      '-c',
      'ls -A /var/www/keys; find / -xdev \\( -name "*.key" -o -name "*.pem" \\) -path "*oauth*" 2>/dev/null; true',
    ]);
    expect(inImage.trim()).toBe('');
    const tracked = run('git', ['ls-files']).split('\n');
    expect(tracked.filter((f) => /\.(key|pem)$/.test(f))).toEqual([]);
    // Secrets only ever appear as local defaults in .env.example (and docs that quote it).
    const secretHits = run('git', [
      'grep',
      '-l',
      '-F',
      '-e',
      env.oauthClient('bff').secret,
      '-e',
      env.oauthClient('other').secret,
      '--',
      '.',
      ':!*.md',
    ])
      .split('\n')
      .filter(Boolean);
    expect(secretHits).toEqual(['.env.example']);
  });
});
