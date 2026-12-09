// The BFF session (spec S06, decision D27): the Drupal tokens live in an encrypted,
// authenticated cookie (`kh_session`), so the browser never sees a token and the BFF
// needs no session store. AES-256-GCM from Node's crypto: confidentiality and integrity
// in one primitive, no third-party dependency. Framework-free so proxy.ts, route
// handlers, pages and tests can all use it.
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';

export const SESSION_COOKIE = 'kh_session';
/** Matches the Drupal refresh token lifetime (D24): the session cannot outlive it. */
export const SESSION_MAX_AGE_S = 14 * 24 * 60 * 60;
const VERSION = 'v1';

export interface SessionUser {
  name: string;
  /** Drupal roles without `authenticated`, e.g. ["reader"] or ["editor"]. */
  roles: string[];
}

export interface Session {
  /** Random id, used to revoke the session on logout. */
  sid: string;
  accessToken: string;
  refreshToken: string;
  /** Epoch milliseconds when the access token expires. */
  expiresAt: number;
  user: SessionUser;
}

function key(secret = process.env.SESSION_SECRET): Buffer {
  if (!secret || secret.length < 32) {
    throw new Error('SESSION_SECRET must be set and at least 32 characters long');
  }
  // Derives a fixed-size AES key from the configured secret.
  return createHash('sha256').update(`kh_session:${secret}`).digest();
}

/** `v1.<iv>.<ciphertext>.<tag>`, base64url parts. */
export function sealSession(session: Session, secret?: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(secret), iv);
  cipher.setAAD(Buffer.from(VERSION));
  const data = Buffer.concat([cipher.update(JSON.stringify(session), 'utf8'), cipher.final()]);
  return [VERSION, iv, data, cipher.getAuthTag()]
    .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
    .join('.');
}

/** The session in `value`, or null if it is missing, tampered with or malformed. */
export function unsealSession(value: string | undefined, secret?: string): Session | null {
  if (!value) return null;
  const [version, iv, data, tag] = value.split('.');
  if (version !== VERSION || !iv || !data || !tag) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key(secret), Buffer.from(iv, 'base64url'));
    decipher.setAAD(Buffer.from(VERSION));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    const json = Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
    const s = JSON.parse(json) as Session;
    if (
      typeof s.sid !== 'string' ||
      typeof s.accessToken !== 'string' ||
      typeof s.refreshToken !== 'string' ||
      typeof s.expiresAt !== 'number' ||
      typeof s.user?.name !== 'string' ||
      !Array.isArray(s.user.roles)
    ) {
      return null;
    }
    return isRevoked(s.sid) ? null : s;
  } catch {
    return null;
  }
}

export const newSessionId = (): string => randomUUID();

/** Treats a token that expires within the next 30 s as expired, to absorb clock skew. */
export const isExpired = (s: Session, now = Date.now()): boolean => s.expiresAt - 30_000 <= now;

// Logout revocation. The cookie is self-contained, so a copy taken before logout would
// still decrypt; the session id is remembered until the session could have expired
// anyway. In memory: one frontend instance (D27). Several instances need a shared store.
const revoked = new Map<string, number>();

export function revokeSession(sid: string, now = Date.now()): void {
  for (const [id, until] of revoked) if (until <= now) revoked.delete(id);
  revoked.set(sid, now + SESSION_MAX_AGE_S * 1000);
}

function isRevoked(sid: string): boolean {
  const until = revoked.get(sid);
  return until !== undefined && until > Date.now();
}

/** Cookie attributes (S06): HttpOnly, SameSite=Lax, Path=/, Secure over HTTPS. */
export function sessionCookieOptions(maxAge = SESSION_MAX_AGE_S) {
  const secure = (process.env.FRONTEND_PUBLIC_URL ?? '').startsWith('https:');
  return { httpOnly: true, sameSite: 'lax' as const, path: '/', secure, maxAge };
}

/** A raw `Set-Cookie` header value, for responses built without next/headers. */
export function sessionSetCookie(value: string | null): string {
  const o = sessionCookieOptions(value ? SESSION_MAX_AGE_S : 0);
  return [
    `${SESSION_COOKIE}=${value ?? ''}`,
    'Path=/',
    `Max-Age=${o.maxAge}`,
    'HttpOnly',
    'SameSite=Lax',
    ...(o.secure ? ['Secure'] : []),
  ].join('; ');
}

/** Reads `kh_session` from a Cookie header. */
export function sessionFromCookieHeader(header: string | null): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === SESSION_COOKIE) return rest.join('=');
  }
  return undefined;
}
