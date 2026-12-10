import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, newNonce, STATIC_SECURITY_HEADERS } from './security-headers';

const directives = (csp: string) =>
  Object.fromEntries(
    csp.split(';').map((d) => {
      const [name, ...values] = d.trim().split(/\s+/);
      return [name, values.join(' ')];
    }),
  );

describe('security headers (D38)', () => {
  it('[AC-S15-01] lets only nonce-bearing scripts run, with no unsafe-inline or eval in production', () => {
    const d = directives(
      contentSecurityPolicy({ nonce: 'abc', cmsPublicUrl: 'http://localhost:8080' }),
    );
    expect(d['script-src']).toBe("'self' 'nonce-abc' 'strict-dynamic'");
    expect(d['script-src']).not.toContain('unsafe');
  });

  it('[AC-S15-01] blocks plugins, base-URL changes, foreign form targets and framing', () => {
    const d = directives(contentSecurityPolicy({ nonce: 'n', cmsPublicUrl: 'http://cms' }));
    expect(d['object-src']).toBe("'none'");
    expect(d['base-uri']).toBe("'self'");
    expect(d['form-action']).toBe("'self'");
    expect(d['frame-ancestors']).toBe("'none'");
    expect(d['default-src']).toBe("'self'");
  });

  it('allows images from the CMS origin only, not its whole URL', () => {
    const d = directives(
      contentSecurityPolicy({ nonce: 'n', cmsPublicUrl: 'https://cms.example.org/sites/x' }),
    );
    expect(d['img-src']).toBe("'self' data: blob: https://cms.example.org");
  });

  it('adds unsafe-eval only in development and upgrade-insecure-requests only over HTTPS', () => {
    const dev = contentSecurityPolicy({ nonce: 'n', cmsPublicUrl: 'x', dev: true });
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).not.toContain('upgrade-insecure-requests');
    const prod = contentSecurityPolicy({ nonce: 'n', cmsPublicUrl: 'https://c', https: true });
    expect(prod).toContain('upgrade-insecure-requests');
  });

  it('makes a fresh 128-bit nonce each time', () => {
    const a = newNonce();
    expect(Buffer.from(a, 'base64')).toHaveLength(16);
    expect(newNonce()).not.toBe(a);
  });

  it('sets nosniff, no framing and a referrer policy on every response', () => {
    const keys = Object.fromEntries(STATIC_SECURITY_HEADERS.map((h) => [h.key, h.value]));
    expect(keys['X-Content-Type-Options']).toBe('nosniff');
    expect(keys['X-Frame-Options']).toBe('DENY');
    expect(keys['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
  });
});
