import Link from 'next/link';
import { ShowTipsAgain } from './ShowTipsAgain';

export function SiteFooter({ tipsHidden = false }: { tipsHidden?: boolean }) {
  return (
    <footer className="vf-footer kh-footer">
      <div className="vf-footer__inner kh-footer__inner">
        <div className="kh-footer__about">
          <p className="kh-footer__name">Knowledge Hub</p>
          <p className="vf-footer__notice kh-footer__notice">
            Research news, guidance, policies and reports, curated by the teams that own them.
          </p>
        </div>
        <nav aria-label="Footer" className="kh-footer__nav">
          <ul className="kh-footer__links">
            <li>
              <Link className="vf-footer__link" href="/">
                Browse content
              </Link>
            </li>
            <li>
              <a className="vf-footer__link" href="/api-docs">
                Content API reference
              </a>
            </li>
            {tipsHidden && (
              <li>
                <ShowTipsAgain />
              </li>
            )}
          </ul>
        </nav>
        <p className="kh-footer__legal">
          Built with the{' '}
          <a href="https://stable.visual-framework.dev/">EMBL-EBI Visual Framework</a>. Sample
          content for demonstration only.
        </p>
      </div>
    </footer>
  );
}
