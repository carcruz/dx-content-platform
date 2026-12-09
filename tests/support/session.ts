import { createCipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { env, type SignedInRole } from './env.js';

// Builds `kh_session` cookies the way the BFF does (frontend/lib/auth/session.ts, D27),
// so tests can put the session in states that are slow to reach for real (an expired
// access token, a bad refresh token). Uses SESSION_SECRET from .env, like the stack.

interface SessionFields {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: { name: string; roles: string[] };
}

export function sealSession(fields: SessionFields): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('Missing env var SESSION_SECRET');
  const key = createHash('sha256').update(`kh_session:${secret}`).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from('v1'));
  const json = JSON.stringify({ sid: randomUUID(), ...fields });
  const data = Buffer.concat([cipher.update(json, 'utf8'), cipher.final()]);
  return ['v1', iv, data, cipher.getAuthTag()]
    .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
    .join('.');
}

/** Fresh tokens straight from Drupal with the BFF's own client (password grant). */
export async function bffTokens(
  role: SignedInRole,
): Promise<{ accessToken: string; refreshToken: string }> {
  const { id, secret } = env.oauthClient('bff');
  const res = await fetch(`${env.cmsUrl}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: id,
      client_secret: secret,
      ...env.credentials(role),
    }),
  });
  const body = (await res.json()) as { access_token: string; refresh_token: string };
  if (res.status !== 200) throw new Error(`bffTokens(${role}) failed with ${res.status}`);
  return { accessToken: body.access_token, refreshToken: body.refresh_token };
}
