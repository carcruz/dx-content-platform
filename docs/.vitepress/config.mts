import path from 'node:path';
import type MarkdownIt from 'markdown-it';
import { defineConfig } from 'vitepress';

const REPO = 'carcruz/dx-content-platform';
const REPO_URL = `https://github.com/${REPO}`;

// Pages whose markdown is written relative to a folder other than their own.
// readme.md only includes the root README, whose links are relative to the repo root.
const SOURCE_DIR: Record<string, string> = { 'readme.md': '' };

/** GitHub's heading anchors, so the same #links work on GitHub and on the site. */
const githubSlug = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');

const isRelative = (href: string) => href !== '' && !/^([a-z][a-z0-9+.-]*:|#|\/)/i.test(href);

/**
 * The markdown in docs/ links to files the way GitHub resolves them: relative to the
 * file, anywhere in the repository. On the site, links that stay inside docs/ remain
 * site links (pages, images); links to the rest of the repository (code, config, the
 * OpenAPI file) point to the file on GitHub.
 */
/**
 * ```mermaid fences become <Mermaid> components (theme/Mermaid.vue), which load the
 * mermaid library only on pages that have a diagram. Bundling it into every page made
 * the whole site slow to become interactive.
 */
function mermaidFences(md: MarkdownIt): void {
  const fence = md.renderer.rules.fence!;
  md.renderer.rules.fence = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    if (token.info.trim() !== 'mermaid') return fence(tokens, idx, options, env, self);
    return `<Mermaid code="${encodeURIComponent(token.content)}" />`;
  };
}

function repoLinks(md: MarkdownIt): void {
  md.core.ruler.push('repo_links', (state) => {
    const page: string = state.env.relativePath ?? '';
    const pageDir = path.posix.join('docs', path.posix.dirname(page));
    const sourceDir = page in SOURCE_DIR ? SOURCE_DIR[page] : pageDir;

    const rewrite = (target: string, isImage: boolean): string => {
      if (!isRelative(target)) return target;
      const [file, hash] = target.split('#');
      if (file === '') return target;
      let resolved = path.posix.normalize(path.posix.join(sourceDir, file));
      // The root README is published as the readme page.
      if (resolved === 'README.md') resolved = 'docs/readme.md';
      const inSite =
        resolved.startsWith('docs/') && (isImage || /\.md$/.test(resolved) || resolved === 'docs/');
      if (inSite) {
        const rel = path.posix.relative(pageDir, resolved) || '.';
        const local = rel.startsWith('.') ? rel : `./${rel}`;
        return hash === undefined ? local : `${local}#${hash}`;
      }
      const kind = isImage ? 'raw' : 'blob';
      return `${REPO_URL}/${kind}/main/${resolved.replace(/\/$/, '')}${hash ? `#${hash}` : ''}`;
    };

    for (const block of state.tokens) {
      for (const token of block.children ?? []) {
        if (token.type === 'link_open') {
          const href = token.attrGet('href');
          if (href) token.attrSet('href', rewrite(href, false));
        } else if (token.type === 'image') {
          const src = token.attrGet('src');
          if (src) token.attrSet('src', rewrite(src, true));
        }
      }
    }
  });
}

export default defineConfig({
    title: 'Knowledge Hub',
    description: 'Headless CMS and digital content platform: architecture, decisions and guides.',
    lang: 'en-GB',
    head: [['link', { rel: 'icon', href: '/dx-content-platform/favicon.ico' }]],
    base: '/dx-content-platform/',
    cleanUrls: true,
    lastUpdated: true,
    // accessibility-results.md is generated and only included by accessibility.md (D36).
    srcExclude: ['**/node_modules/**', 'guide/accessibility-results.md'],
    // The local stack's URLs (localhost:3000 and friends) only exist on a running stack.
    ignoreDeadLinks: 'localhostLinks',
    markdown: {
      anchor: { slugify: githubSlug },
      config: (md) => md.use(repoLinks).use(mermaidFences),
    },
    themeConfig: {
      nav: [
        { text: 'Overview', link: '/' },
        { text: 'At a glance', link: '/at-a-glance' },
        { text: 'Guide', link: '/guide/how-it-works' },
        { text: 'How it was built', link: '/how-it-was-built' },
      ],
      sidebar: [
        { text: 'Overview', link: '/' },
        { text: 'At a glance', link: '/at-a-glance' },
        {
          text: 'Guide',
          items: [
            { text: 'How it works', link: '/guide/how-it-works' },
            { text: 'Content model and CMS', link: '/guide/content-model' },
            { text: 'Access control', link: '/guide/access-control' },
            { text: 'Authentication and sessions', link: '/guide/authentication' },
            { text: 'The API (/api/v1)', link: '/guide/api' },
            { text: 'Frontend', link: '/guide/frontend' },
            { text: 'Design and user experience', link: '/guide/design-ux' },
            { text: 'Accessibility', link: '/guide/accessibility' },
            { text: 'Observability', link: '/guide/observability' },
            { text: 'Testing and CI/CD', link: '/guide/delivery' },
            { text: 'Running it for real', link: '/guide/operations' },
          ],
        },
        {
          text: 'How it was built',
          items: [
            { text: 'Method and traceability', link: '/how-it-was-built' },
            { text: 'Specs overview', link: '/specs/README' },
            { text: 'Requirements', link: '/specs/requirements' },
            { text: 'Testing strategy', link: '/specs/testing-strategy' },
            {
              text: 'Specs S01–S15',
              collapsed: true,
              items: [
                { text: 'S01 Compose and contracts', link: '/specs/S01-platform-compose' },
                { text: 'S02 CMS image and install', link: '/specs/S02-cms-image-install' },
                { text: 'S03 Content model', link: '/specs/S03-content-model' },
                { text: 'S04 Roles, users, seed', link: '/specs/S04-roles-users-seed' },
                { text: 'S05 Access control', link: '/specs/S05-access-control' },
                { text: 'S06 Authentication', link: '/specs/S06-authentication' },
                { text: 'S07 API read', link: '/specs/S07-api-read' },
                { text: 'S08 API write', link: '/specs/S08-api-write' },
                { text: 'S09 Frontend browse', link: '/specs/S09-frontend-browse' },
                { text: 'S10 Frontend editor', link: '/specs/S10-frontend-auth-editor' },
                { text: 'S11 Observability', link: '/specs/S11-observability' },
                { text: 'S12 CI/CD', link: '/specs/S12-ci-cd' },
                { text: 'S13 Documentation', link: '/specs/S13-documentation' },
                { text: 'S14 Home overview', link: '/specs/S14-frontend-overview' },
                { text: 'S15 Security headers', link: '/specs/S15-security-headers' },
              ],
            },
          ],
        },
        {
          text: 'Reference',
          items: [
            { text: 'Setup (README)', link: '/readme' },
            { text: 'Assessment brief', link: '/brief' },
          ],
        },
        {
          text: 'Appendix',
          collapsed: true,
          items: [
            { text: 'Architecture decisions', link: '/decisions' },
            { text: 'Pinned versions', link: '/versions' },
          ],
        },
      ],
      outline: { level: [2, 3] },
      search: { provider: 'local' },
      socialLinks: [{ icon: 'github', link: REPO_URL }],
      editLink: {
        pattern: `${REPO_URL}/edit/main/docs/:path`,
        text: 'Edit this page on GitHub',
      },
      footer: {
        message: 'Technical assessment: headless CMS and digital content platform.',
      },
    },
});
