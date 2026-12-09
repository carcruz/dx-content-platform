import { expect, test } from '@playwright/test';
import { expectNoA11yViolations } from '../support/a11y.js';
import { sample, seed } from '../support/seed.js';

// E2E-02 (docs/specs/testing-strategy.md): restricted items are not listed for anonymous
// users, and opening one directly asks them to sign in. Spec S09, AC-S09-07 (and D15:
// drafts are 404 to anyone but editors).

const restricted = sample('restricted', 'published');
const draft = sample('public', 'draft');
const hidden = seed.items.filter((i) => i.accessLevel === 'restricted' || i.status === 'draft');

test.describe('E2E-02 restricted content as anonymous', () => {
  test('[AC-S09-07] restricted and draft items are not listed on any page', async ({ page }) => {
    for (let n = 1; ; n++) {
      await page.goto(n === 1 ? '/' : `/?page=${n}`);
      for (const item of hidden) {
        await expect(page.getByRole('link', { name: item.title, exact: true })).toHaveCount(0);
      }
      const next = page
        .getByRole('navigation', { name: 'Pagination' })
        .getByRole('link', { name: 'Next page' });
      if ((await next.count()) === 0) break;
    }
  });

  test('[AC-S09-07] opening a restricted item shows the sign-in prompt, not the content', async ({
    page,
  }) => {
    await page.goto(`/knowledge/${restricted.uuid}`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sign in to view this content' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign in' }).last()).toHaveAttribute(
      'href',
      `/login?next=${encodeURIComponent(`/knowledge/${restricted.uuid}`)}`,
    );
    await expect(page.getByText(restricted.title)).toHaveCount(0);
    await expect(page.getByText(restricted.summary)).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test('[AC-S09-08] opening a draft shows the 404 page with status 404', async ({ page }) => {
    const response = await page.goto(`/knowledge/${draft.uuid}`);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await expect(page.getByText(draft.title)).toHaveCount(0);
  });
});
