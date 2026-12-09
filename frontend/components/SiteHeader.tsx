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
          {/* Three filed index tabs: a collection of knowledge (decision D35). */}
          <svg
            className="kh-header__mark"
            viewBox="0 0 36 36"
            width="36"
            height="36"
            aria-hidden="true"
            focusable="false"
          >
            <rect x="4" y="5" width="22" height="7" rx="1" fill="#18974c" />
            <rect x="7" y="14.5" width="22" height="7" rx="1" fill="#007b53" />
            <rect x="10" y="24" width="22" height="7" rx="1" fill="#fff" />
          </svg>
          <span className="kh-header__name">
            <strong>Knowledge</strong> Hub
          </span>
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
