import { describe, expect, it } from 'vitest';
import { env } from '../support/env.js';
import { login } from '../support/http.js';
import { sample } from '../support/seed.js';

// Spec S15: docs/specs/S15-security-headers.md (decision D38).

const get = (path: string, cookie?: string) =>
  fetch(`${env.frontendUrl}${path}`, {
    redirect: 'manual',
    headers: cookie ? { cookie } : {},
  });

const nonceOf = (csp: string | null): string | undefined => csp?.match(/'nonce-([^']+)'/)?.[1];

const publicItem = sample('public', 'published');
const pages = ['/', `/knowledge/${publicItem.uuid}`, '/login', '/api-docs', '/no-such-page'];

describe('S15 security headers', () => {
  it('[AC-S15-02] every page carries the policy with a nonce, anonymous and signed in', async () => {
    const editor = await login('editor');
    for (const [path, cookie] of [
      ...pages.map((p) => [p, undefined] as const),
      ['/', editor] as const,
      ['/editor/new', editor] as const,
    ]) {
      const res = await get(path, cookie);
      const csp = res.headers.get('content-security-policy');
      expect(csp, path).toContain("frame-ancestors 'none'");
      expect(csp, path).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
      expect(nonceOf(csp), path).toBeTruthy();
      // The nonce Next.js put on its scripts is the one in the header.
      if (res.status === 200) expect(await res.text(), path).toContain(`nonce="${nonceOf(csp)}"`);
    }
  });

  it('[AC-S15-02] two requests get different nonces', async () => {
    const a = nonceOf((await get('/')).headers.get('content-security-policy'));
    const b = nonceOf((await get('/')).headers.get('content-security-policy'));
    expect(a).toBeTruthy();
    expect(a).not.toBe(b);
  });

  it('[AC-S15-03] pages, API answers and errors carry nosniff, no framing and a referrer policy', async () => {
    for (const path of [
      '/',
      '/api/v1/knowledge',
      `/api/v1/knowledge/${sample('restricted', 'published').uuid}`,
      '/api/v1/knowledge?pageSize=999',
      '/api/health',
      '/no-such-page',
    ]) {
      const res = await get(path);
      expect(res.headers.get('x-content-type-options'), path).toBe('nosniff');
      expect(res.headers.get('x-frame-options'), path).toBe('DENY');
      expect(res.headers.get('referrer-policy'), path).toBe('strict-origin-when-cross-origin');
    }
  });
});
