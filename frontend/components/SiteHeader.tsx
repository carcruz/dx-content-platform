import Link from 'next/link';

/**
 * VF global header. The account area on the right is a slot: spec S10 replaces the
 * "Sign in" link with the user menu (name, Sign out, New content for editors).
 */
export function SiteHeader({ account }: { account?: React.ReactNode }) {
  return (
    <header className="vf-global-header kh-header">
      <div className="kh-header__inner">
        <Link href="/" className="kh-header__brand">
          <span className="kh-header__mark" aria-hidden="true">
            KH
          </span>
          <span className="kh-header__name">Knowledge Hub</span>
        </Link>
        <nav aria-label="Main" className="kh-header__nav">
          <ul className="kh-header__list">
            <li>
              <Link href="/" className="kh-header__link">
                Browse content
              </Link>
            </li>
          </ul>
        </nav>
        <div className="kh-header__account">
          {account ?? (
            <Link href="/login" className="kh-header__link kh-header__signin">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
