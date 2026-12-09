import { describe, expect, it } from 'vitest';
import { checkReadiness } from './health';

const respond = (status: number) => (async () => new Response(null, { status })) as typeof fetch;

describe('checkReadiness', () => {
  it('is ok when the CMS health endpoint returns 200', async () => {
    expect(await checkReadiness('http://cms', respond(200))).toEqual({
      status: 'ok',
      checks: { cms: 'ok' },
    });
  });

  it('is degraded when the CMS returns an error status', async () => {
    expect((await checkReadiness('http://cms', respond(503))).status).toBe('degraded');
  });

  it('is degraded when the CMS is unreachable', async () => {
    const unreachable = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    expect((await checkReadiness('http://cms', unreachable)).checks.cms).toBe('fail');
  });
});
