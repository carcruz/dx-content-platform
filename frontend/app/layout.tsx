import type { Metadata } from 'next';
import { cookies } from 'next/headers';
// EMBL-EBI Visual Framework 2.x: precompiled component CSS from npm (pinned), bundled and
// served by this app, so nothing is loaded from a CDN at runtime.
import '@visual-framework/vf-body/vf-body.css';
import '@visual-framework/vf-text/vf-text.css';
import '@visual-framework/vf-heading/vf-heading.css';
import '@visual-framework/vf-link/vf-link.css';
import '@visual-framework/vf-stack/vf-stack.css';
import '@visual-framework/vf-grid/vf-grid.css';
import '@visual-framework/vf-content/vf-content.css';
import '@visual-framework/vf-button/vf-button.css';
import '@visual-framework/vf-form/vf-form.css';
import '@visual-framework/vf-search/vf-search.css';
import '@visual-framework/vf-badge/vf-badge.css';
import '@visual-framework/vf-card/vf-card.css';
import '@visual-framework/vf-pagination/vf-pagination.css';
import '@visual-framework/vf-breadcrumbs/vf-breadcrumbs.css';
import '@visual-framework/vf-global-header/vf-global-header.css';
import '@visual-framework/vf-footer/vf-footer.css';
import '@visual-framework/vf-utility-classes/vf-utility-classes.css';
import '@/styles/fonts.css';
import '@/styles/app.css';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { UserMenu } from '@/components/UserMenu';
import { currentUser } from '@/lib/content';
import { parseHiddenTips, TIPS_COOKIE } from '@/lib/tips';

export const metadata: Metadata = {
  title: { default: 'Knowledge Hub', template: '%s | Knowledge Hub' },
  description: 'Discover and read published knowledge content.',
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="vf-body kh-body">
        <a className="kh-skip-link" href="#main-content">
          Skip to main content
        </a>
        <SiteHeader account={<UserMenu user={await currentUser()} />} />
        <main id="main-content" tabIndex={-1} className="kh-main">
          {children}
        </main>
        <SiteFooter
          tipsHidden={parseHiddenTips((await cookies()).get(TIPS_COOKIE)?.value).size > 0}
        />
      </body>
    </html>
  );
}
