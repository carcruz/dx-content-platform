// Content facade for pages: the in-process content API (@/lib/api/knowledge, spec S07),
// or the seed-backed mock when API_MOCK=1 (frontend development without the CMS).
// Both expose identical signatures; pages import from here only.
import { cookies } from 'next/headers';
import { authFromSession } from '@/lib/api/auth';
import * as api from '@/lib/api/knowledge';
import type { Auth } from '@/lib/api/types';
import {
  isExpired,
  SESSION_COOKIE,
  unsealSession,
  type Session,
  type SessionUser,
} from '@/lib/auth/session';
import * as mock from '@/lib/mock/knowledge';

export const isMock = (): boolean => process.env.API_MOCK === '1';
// Only the fixed contract functions (spec S07); the API module may export more helpers.
type ContentApi = Pick<typeof api, 'listKnowledge' | 'getKnowledge' | 'listCategories'>;
const impl = (): ContentApi => (isMock() ? mock : api);

export const listKnowledge: typeof api.listKnowledge = (query, auth) =>
  impl().listKnowledge(query, auth);
export const getKnowledge: typeof api.getKnowledge = (id, auth) => impl().getKnowledge(id, auth);
export const listCategories: typeof api.listCategories = () => impl().listCategories();

/**
 * Who is browsing: the `kh_session` cookie decrypted on the server (S06). The proxy has
 * already refreshed an expired access token and forwarded the renewed cookie, so an
 * expired session here means the refresh failed: anonymous.
 */
export async function currentAuth(): Promise<Auth> {
  const session = await currentSession();
  return session ? authFromSession(session) : { kind: 'anonymous' };
}

/** The signed-in user for the header and the editor pages, or null. */
export async function currentUser(): Promise<SessionUser | null> {
  return (await currentSession())?.user ?? null;
}

async function currentSession(): Promise<Session | null> {
  const session = unsealSession((await cookies()).get(SESSION_COOKIE)?.value);
  return session && !isExpired(session) ? session : null;
}
