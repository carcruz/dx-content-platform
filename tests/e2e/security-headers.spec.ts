import { expect, test, type Page } from '@playwright/test';
import { env } from '../support/env.js';
import { sample } from '../support/seed.js';

// E2E-09 (docs/specs/testing-strategy.md): pages work under the Content-Security-Policy,
// spec S15, AC-S15-04. A violation shows up as a `securitypolicyviolation` event and a
// console error; both are collected for the whole test.

function watchViolations(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /Content[- ]Security[- ]Policy/i.test(msg.text())) {
      violations.push(msg.text());
    }
  });
  void page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`Content-Security-Policy violation: ${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  return violations;
}

const item = sample('public', 'published');

test('[AC-S15-04] public pages load and search works with no policy violation', async ({
  page,
}) => {
  const violations = watchViolations(page);
  for (const path of ['/', `/knowledge/${item.uuid}`, '/api-docs', '/no-such-page']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
  }
  await page.goto('/');
  await page.getByLabel('Search', { exact: true }).fill(item.title.split(' ')[0]!);
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(/[?&]q=/);
  await expect(page.locator('#result-count')).toBeVisible();
  expect(violations).toEqual([]);
});

test('[AC-S15-04] sign-in and the editor form work with no policy violation', async ({ page }) => {
  const violations = watchViolations(page);
  await page.goto('/login?next=/editor/new');
  const { username, password } = env.credentials('editor');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/editor\/new$/);
  // A client-side check only runs if the page hydrated: submit empty, expect the summary.
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByTestId('error-summary')).toBeFocused();
  expect(violations).toEqual([]);
});
