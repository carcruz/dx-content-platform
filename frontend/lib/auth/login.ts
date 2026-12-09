// Sign-in, sign-out and "who am I" for browser clients (spec S06).
import { z } from 'zod';
import { ApiError } from '@/lib/api/errors';
import type { Auth } from '@/lib/api/types';
import { recordAuthEvent } from '@/lib/metrics';
import { GrantRejected, passwordGrant, tokenRoles } from './oauth';
import { newSessionId, revokeSession, sealSession, type SessionUser } from './session';

export const loginSchema = z.strictObject({
  username: z
    .string()
    .trim()
    .min(1, 'Enter your username')
    .max(60, 'Must be at most 60 characters'),
  password: z.string().min(1, 'Enter your password').max(128, 'Must be at most 128 characters'),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** Roles a frontend user can hold; anything else (administrator) uses the CMS directly. */
const FRONTEND_ROLES = ['reader', 'editor'];

const invalidCredentials = () =>
  // No hint about which part was wrong.
  new ApiError(401, 'invalid_credentials', 'The username or password is incorrect.');

/** Password grant, role lookup, admin refusal. Returns the user and the sealed cookie. */
export async function signIn(input: LoginInput): Promise<{ user: SessionUser; sealed: string }> {
  let tokens;
  try {
    tokens = await passwordGrant(input.username, input.password);
  } catch (err) {
    if (err instanceof GrantRejected) {
      recordAuthEvent('login_failure');
      throw invalidCredentials();
    }
    throw err;
  }
  const roles = await tokenRoles(tokens.accessToken);
  if (roles === null) throw invalidCredentials();
  if (roles.includes('administrator')) {
    // R-AUTH-02: the CMS administrator works in Drupal, never through the frontend.
    // The token stays unused on the server and expires on its own (15 minutes).
    recordAuthEvent('login_failure');
    throw new ApiError(403, 'admin_use_cms', 'Administrators sign in to the CMS directly.');
  }
  const user = { name: input.username, roles: roles.filter((r) => FRONTEND_ROLES.includes(r)) };
  recordAuthEvent('login_success');
  return { user, sealed: sealSession({ sid: newSessionId(), ...tokens, user }) };
}

/** Ends the session: the cookie value stops working even if a copy was kept. */
export function signOut(auth: Auth): void {
  if (auth.kind === 'bearer' && auth.session) {
    revokeSession(auth.session.sid);
    recordAuthEvent('logout');
  }
}

/** The signed-in user, or null. Only meaningful for a session; a bearer caller has no name. */
export const currentUser = (auth: Auth): SessionUser | null =>
  auth.kind === 'bearer' && auth.session
    ? {
        name: auth.session.name,
        roles: (auth.roles ?? []).filter((r) => FRONTEND_ROLES.includes(r)),
      }
    : null;
