import path from 'node:path';
import { test, type Page } from '@playwright/test';
import { env } from '../support/env.js';
import { sample, seed } from '../support/seed.js';
import { authFile, OUT_DIR } from './setup.js';

// One test per image in docs/screenshots. File names are the ones the README and the
// guides already link to.

type Role = 'anonymous' | 'reader' | 'editor';

interface Shot {
  file: string;
  role: Role;
  path: string;
  /** CSS selector to capture instead of the viewport. */
  element?: string;
  fullPage?: boolean;
  phone?: boolean;
  /** Viewport height for a desktop capture, when 900 px is not the right crop. */
  height?: number;
  prepare?: (page: Page) => Promise<void>;
}

const publicItem = seed.items.find(
  (i) => i.accessLevel === 'public' && i.status === 'published' && i.featuredImage,
)!;
const restricted = sample('restricted', 'published');
const draft = sample('public', 'draft');
const { keyword, noResultsKeyword } = seed.searchFixtures;

const hideTips = (role: string) => async (page: Page) => {
  await page.context().addCookies([{ name: 'kh_tips_hidden', value: role, url: page.url() }]);
  await page.reload();
};

const SHOTS: Shot[] = [
  { file: 'ux-home.png', role: 'anonymous', path: '/', height: 1180, prepare: hideTips('visitor') },
  { file: 's09-listing.png', role: 'anonymous', path: '/', fullPage: true },
  {
    file: 's09-detail.png',
    role: 'anonymous',
    path: `/knowledge/${publicItem.uuid}`,
    fullPage: true,
  },
  { file: 'ux-overview.png', role: 'anonymous', path: '/', element: '.kh-gel-section' },
  {
    file: 'ux-overview-reader.png',
    role: 'reader',
    path: '/',
    element: '.kh-gel-section',
    prepare: hideTips('reader'),
  },
  {
    file: 'ux-empty-search.png',
    role: 'anonymous',
    path: `/?q=${noResultsKeyword}`,
    prepare: hideTips('visitor'),
  },
  { file: 'ux-restricted-prompt.png', role: 'anonymous', path: `/knowledge/${restricted.uuid}` },
  {
    file: 'ux-form-errors.png',
    role: 'editor',
    path: '/editor/new',
    prepare: async (page) => {
      await page.getByRole('button', { name: 'Save draft' }).click();
      await page.locator('[aria-invalid="true"]').first().waitFor();
    },
  },
  { file: 'ux-forbidden.png', role: 'reader', path: '/editor' },
  { file: 'ux-editor-dashboard.png', role: 'editor', path: '/editor', prepare: hideTips('editor') },
  {
    file: 'ux-save-confirmation.png',
    role: 'editor',
    path: `/knowledge/${draft.uuid}?saved=updated`,
  },
  {
    file: 'ux-mobile-results.png',
    role: 'anonymous',
    path: `/?q=${keyword}`,
    phone: true,
    prepare: async (page) => {
      await hideTips('visitor')(page);
      // Start at the result count, so the cards are in view.
      await page
        .locator('#results')
        .evaluate((el) => window.scrollTo(0, (el as HTMLElement).offsetTop - 16));
    },
  },
  { file: 'ux-api-docs.png', role: 'anonymous', path: '/api-docs' },
];

for (const shot of SHOTS) {
  test.describe(shot.file, () => {
    test.use({
      storageState: shot.role === 'anonymous' ? { cookies: [], origins: [] } : authFile(shot.role),
      ...(shot.height ? { viewport: { width: 1280, height: shot.height } } : {}),
      ...(shot.phone
        ? {
            viewport: { width: 390, height: 844 },
            isMobile: true,
            hasTouch: true,
            deviceScaleFactor: 2,
          }
        : {}),
    });

    test(`capture ${shot.file}`, async ({ page }) => {
      await page.goto(shot.path);
      await shot.prepare?.(page);
      // Lazy images below the fold would be blank in a full-page or scrolled capture.
      await page.evaluate(async () => {
        const images = [...document.images];
        for (const img of images) img.loading = 'eager';
        await Promise.all(images.map((img) => img.decode().catch(() => undefined)));
        await document.fonts.ready;
      });
      const out = path.join(OUT_DIR, shot.file);
      if (shot.element) await page.locator(shot.element).screenshot({ path: out });
      else await page.screenshot({ path: out, fullPage: shot.fullPage ?? false });
    });
  });
}

test.describe('grafana-overview.png', () => {
  test.use({
    // Tall enough that Grafana renders every panel (it only draws panels in view).
    viewport: { width: 1600, height: 1650 },
    extraHTTPHeaders: { Authorization: env.grafanaAuth() },
  });

  test('capture grafana-overview.png', async ({ page }) => {
    await page.goto(`${env.grafanaUrl}/d/platform-overview?kiosk&from=now-15m&to=now`);
    await page.getByText('PASS').first().waitFor();
    await page.getByText('Firing and pending alerts').waitFor();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1500); // time series finish drawing after their data arrives
    await page.screenshot({ path: path.join(OUT_DIR, 'grafana-overview.png') });
  });
});
