import { describe, expect, it } from 'vitest';
import { env, type SignedInRole } from '../support/env.js';
import { drupalToken } from '../support/http.js';
import { sample } from '../support/seed.js';

// Drupal side of spec S06: OAuth consumers, scopes and the role lookup the BFF uses.
async function token(role: SignedInRole, client: 'bff' | 'other'): Promise<string | number> {
  const { id, secret } = env.oauthClient(client);
  const { username, password } = env.credentials(role);
  const res = await fetch(`${env.cmsUrl}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: id,
      client_secret: secret,
      username,
      password,
    }),
  });
  if (res.status !== 200) return res.status;
  return ((await res.json()) as { access_token: string }).access_token;
}

async function debugRoles(bearer: string): Promise<string[]> {
  const res = await fetch(`${env.cmsUrl}/oauth/debug?_format=json`, {
    headers: { Authorization: `Bearer ${bearer}` },
  });
  expect(res.status).toBe(200);
  const { roles } = (await res.json()) as { roles: string[] | Record<string, string> };
  return Object.values(roles).sort();
}

describe('S06 (Drupal side) OAuth consumers', () => {
  it('[AC-S06-06] both consumers issue password-grant tokens carrying the user role', async () => {
    for (const client of ['bff', 'other'] as const) {
      for (const role of ['reader', 'editor'] as const) {
        const t = await token(role, client);
        expect(typeof t, `${client}/${role}`).toBe('string');
        expect(await debugRoles(t as string)).toEqual(['authenticated', role]);
      }
    }
  });

  it('[AC-S06-06] a token from the second consumer gets the same JSON:API access', async () => {
    const rp = sample('restricted', 'published');
    for (const client of ['bff', 'other'] as const) {
      const res = await fetch(`${env.cmsUrl}/jsonapi/node/knowledge_content/${rp.uuid}`, {
        headers: { Authorization: `Bearer ${await drupalToken('reader', client)}` },
      });
      expect(res.status, client).toBe(200);
    }
  });

  it('[AC-S06-07] only the BFF consumer can see that a login is an administrator', async () => {
    expect(await debugRoles((await token('admin', 'bff')) as string)).toEqual([
      'administrator',
      'authenticated',
    ]);
    expect(await debugRoles((await token('admin', 'other')) as string)).toEqual(['authenticated']);
  });
});
