import Link from 'next/link';
import type { SessionUser } from '@/lib/auth/session';
import { SignOutButton } from './SignOutButton';

/**
 * Header account area (S10): "Sign in", or the user's name, "New content" for editors
 * and "Sign out". It only reflects the session; the server enforces every rule.
 */
export function UserMenu({ user }: { user: SessionUser | null }) {
  if (!user) {
    return (
      <Link href="/login" className="kh-header__link kh-header__signin">
        Sign in
      </Link>
    );
  }
  return (
    <ul className="kh-header__list kh-user-menu" aria-label="Account">
      {user.roles.includes('editor') && (
        <>
          <li>
            <Link href="/editor" className="kh-header__link">
              Manage content
            </Link>
          </li>
          <li>
            <Link href="/editor/new" className="kh-header__link">
              New content
            </Link>
          </li>
        </>
      )}
      <li className="kh-user-menu__name">
        <span className="vf-u-sr-only">Signed in as </span>
        <span data-testid="user-name">{user.name}</span>
      </li>
      <li>
        <SignOutButton />
      </li>
    </ul>
  );
}
