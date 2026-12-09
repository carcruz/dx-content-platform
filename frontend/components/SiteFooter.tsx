import Link from 'next/link';

export function SiteFooter() {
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
              <a className="vf-footer__link" href="/api/v1/openapi.json">
                Content API (OpenAPI)
              </a>
            </li>
          </ul>
        </nav>
        <p className="vf-footer__legal kh-footer__legal">
          Built with the{' '}
          <a href="https://stable.visual-framework.dev/">EMBL-EBI Visual Framework</a>. Sample
          content for demonstration only.
        </p>
      </div>
    </footer>
  );
}
