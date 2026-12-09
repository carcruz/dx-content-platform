import { describe, expect, it } from 'vitest';
import { env, type SignedInRole } from '../support/env.js';
import { drupalToken } from '../support/http.js';
import { sample } from '../support/seed.js';
import { bffTokens, sealSession } from '../support/session.js';

// Spec S06 (BFF side): docs/specs/S06-authentication.md. AC-S06-09 is in cms-static.test.ts.
const base = `${env.frontendUrl}/api/v1`;
const json = { 'Content-Type': 'application/json' };

interface ErrorBody {
  error: { status: number; code: string; details?: { field: string }[] };
}

async function loginRaw(body: unknown, headers: Record<string, string> = {}) {
  return fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { ...json, Origin: env.frontendOrigin, ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

/** A fresh session cookie (not the cached one from support/http, since some tests end it). */
async function freshCookie(role: SignedInRole): Promise<string> {
  const res = await loginRaw(env.credentials(role));
  expect(res.status).toBe(200);
  return cookieOf(res)!;
}

const cookieOf = (res: Response): string | undefined =>
  res.headers
    .getSetCookie()
    .find((c) => c.startsWith('kh_session='))
    ?.split(';')[0];

const me = (cookie?: string) =>
  fetch(`${base}/auth/me`, { headers: cookie ? { Cookie: cookie } : {} });

describe('S06 authentication (BFF)', () => {
  it('[AC-S06-01] reader and editor log in: 200 {name, roles}, HttpOnly cookie, no token', async () => {
    for (const role of ['reader', 'editor'] as const) {
      const res = await loginRaw(env.credentials(role));
      expect(res.status, role).toBe(200);
      const text = await res.text();
      expect(JSON.parse(text)).toEqual({ name: role, roles: [role] });
      expect(text).not.toMatch(/token|eyJ/i);
      const setCookie = res.headers.getSetCookie().find((c) => c.startsWith('kh_session='));
      expect(setCookie).toMatch(/;\s*HttpOnly/i);
      expect(setCookie).toMatch(/;\s*SameSite=Lax/i);
      expect(setCookie).toMatch(/;\s*Path=\//i);
      // The cookie is the sealed (encrypted) format, not a readable token.
      expect(setCookie).toMatch(/^kh_session=v1\.[\w-]+\.[\w-]+\.[\w-]+;/);
    }
  });

  it('[AC-S06-02] wrong credentials give 401 invalid_credentials, without a hint', async () => {
    for (const body of [
      { username: 'editor', password: 'wrong-password' },
      { username: 'no-such-user', password: 'wrong-password' },
    ]) {
      const res = await loginRaw(body);
      expect(res.status).toBe(401);
      const err = (await res.json()) as ErrorBody & { error: { message: string } };
      expect(err.error.code).toBe('invalid_credentials');
      expect(err.error.message).toBe('The username or password is incorrect.');
      expect(res.headers.getSetCookie().join()).not.toContain('kh_session=v1');
    }
  });

  it('[AC-S06-02] a malformed login body gives 400 or 422', async () => {
    expect((await loginRaw('{not json')).status).toBe(400);
    const missing = await loginRaw({ username: 'editor' });
    expect(missing.status).toBe(422);
    const body = (await missing.json()) as ErrorBody;
    expect(body.error.code).toBe('validation_failed');
    expect(body.error.details?.map((d) => d.field)).toContain('password');
  });

  it('[AC-S06-03] /auth/me returns the user with the cookie and 401 without it', async () => {
    const cookie = await freshCookie('reader');
    const res = await me(cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ name: 'reader', roles: ['reader'] });
    const anonymous = await me();
    expect(anonymous.status).toBe(401);
    expect(((await anonymous.json()) as ErrorBody).error.code).toBe('authentication_required');
  });

  it('[AC-S06-04] after logout the same cookie gets 401 from /auth/me', async () => {
    const cookie = await freshCookie('reader');
    expect((await me(cookie)).status).toBe(200);
    const out = await fetch(`${base}/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookie, Origin: env.frontendOrigin },
    });
    expect(out.status).toBe(204);
    expect(out.headers.getSetCookie().join()).toMatch(/kh_session=;.*Max-Age=0/i);
    // Replaying the old cookie value does not bring the session back.
    expect((await me(cookie)).status).toBe(401);
  });

  it('[AC-S06-05] a cookie-authenticated POST from another Origin gets 403', async () => {
    const cookie = await freshCookie('editor');
    for (const origin of ['http://evil.example', undefined]) {
      const res = await fetch(`${base}/auth/logout`, {
        method: 'POST',
        headers: { Cookie: cookie, ...(origin ? { Origin: origin } : {}) },
      });
      expect(res.status, String(origin)).toBe(403);
    }
    // The session survived the refused requests.
    expect((await me(cookie)).status).toBe(200);
    // A login form posted from another site is refused too (login CSRF).
    expect(
      (await loginRaw(env.credentials('reader'), { Origin: 'http://evil.example' })).status,
    ).toBe(403);
  });

  it('[AC-S06-06] a bearer token from the second OAuth client gets the same access as a session', async () => {
    const rp = sample('restricted', 'published');
    const pd = sample('public', 'draft');
    const bearer = { Authorization: `Bearer ${await drupalToken('reader', 'other')}` };
    const cookie = { Cookie: await freshCookie('reader') };
    for (const headers of [bearer, cookie]) {
      expect((await fetch(`${base}/knowledge/${rp.uuid}`, { headers })).status).toBe(200);
      expect((await fetch(`${base}/knowledge/${pd.uuid}`, { headers })).status).toBe(404);
    }
    const whoami = await me(undefined);
    expect(whoami.status).toBe(401);
    const bearerMe = await fetch(`${base}/auth/me`, { headers: bearer });
    expect(bearerMe.status).toBe(200);
    expect(await bearerMe.json()).toEqual({ name: 'reader', roles: ['reader'] });
  });

  it('[AC-S06-07] an admin login through the frontend gets 403 admin_use_cms', async () => {
    const res = await loginRaw(env.credentials('admin'));
    expect(res.status).toBe(403);
    expect(((await res.json()) as ErrorBody).error.code).toBe('admin_use_cms');
    expect(cookieOf(res)).toBeUndefined();
  });

  it('[AC-S06-08] an expired access token with a valid refresh token renews transparently', async () => {
    const tokens = await bffTokens('reader');
    const cookie = `kh_session=${sealSession({
      ...tokens,
      expiresAt: Date.now() - 60_000,
      user: { name: 'reader', roles: ['reader'] },
    })}`;
    const rp = sample('restricted', 'published');
    const res = await fetch(`${base}/knowledge/${rp.uuid}`, { headers: { Cookie: cookie } });
    expect(res.status).toBe(200);
    const renewed = cookieOf(res);
    expect(renewed).toBeTruthy();
    expect(renewed).not.toBe(cookie);
    expect((await me(renewed)).status).toBe(200);
  });

  it('[AC-S06-08] an invalid refresh token gives 401 and clears the cookie', async () => {
    const tokens = await bffTokens('reader');
    const cookie = `kh_session=${sealSession({
      accessToken: tokens.accessToken,
      refreshToken: 'not-a-valid-refresh-token',
      expiresAt: Date.now() - 60_000,
      user: { name: 'reader', roles: ['reader'] },
    })}`;
    const res = await me(cookie);
    expect(res.status).toBe(401);
    expect(res.headers.getSetCookie().join()).toMatch(/kh_session=;.*Max-Age=0/i);
    const listing = await fetch(`${base}/knowledge`, { headers: { Cookie: cookie } });
    expect(listing.status).toBe(401);
  });

  it('[AC-S06-08] a tampered cookie is not a session', async () => {
    const cookie = await freshCookie('reader');
    const tampered = cookie.slice(0, -4) + (cookie.endsWith('AAAA') ? 'BBBB' : 'AAAA');
    expect((await me(tampered)).status).toBe(401);
  });
});
