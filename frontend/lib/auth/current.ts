// Turns the `kh_session` cookie into a usable session: decrypts it and, when the access
// token has expired, refreshes it once (S06). The caller writes `setCookie` back to the
// browser: the renewed session, or a cleared cookie when the refresh failed.
import { recordAuthEvent } from '@/lib/metrics';
import { GrantRejected, refreshGrant } from './oauth';
import { isExpired, sealSession, sessionSetCookie, unsealSession, type Session } from './session';

export interface ResolvedSession {
  session: Session | null;
  /** A `Set-Cookie` value to send back, when the session changed. */
  setCookie?: string;
  /** The new sealed value, when the session was renewed (for the forwarded request). */
  sealed?: string;
  /** True when a cookie was sent but is no longer usable (expired, tampered, revoked). */
  invalid: boolean;
}

export async function resolveSession(cookie: string | undefined): Promise<ResolvedSession> {
  if (!cookie) return { session: null, invalid: false };
  const session = unsealSession(cookie);
  if (!session) return { session: null, setCookie: sessionSetCookie(null), invalid: true };
  if (!isExpired(session)) return { session, invalid: false };
  try {
    const tokens = await refreshGrant(session.refreshToken);
    const renewed: Session = { ...session, ...tokens };
    const sealed = sealSession(renewed);
    return { session: renewed, sealed, setCookie: sessionSetCookie(sealed), invalid: false };
  } catch (err) {
    if (!(err instanceof GrantRejected)) throw err;
    recordAuthEvent('refresh_failure');
    return { session: null, setCookie: sessionSetCookie(null), invalid: true };
  }
}
