import { expect, test, type Page } from '@playwright/test';
import { expectNoA11yViolations } from '../support/a11y.js';
import { env } from '../support/env.js';
import { seed, visibleTo } from '../support/seed.js';

// E2E-08 (docs/specs/testing-strategy.md): the home-page overview, spec S16, AC-S16-01..06.
// Counts are compared with the API, asked in the same browser context (so with the same
// session), so items other suites publish meanwhile do not break the run.

const readerOnly = visibleTo('reader').filter((i) => i.accessLevel === 'restricted');
const hidden = seed.items.filter((i) => i.accessLevel === 'restricted' || i.status === 'draft');

const overview = (page: Page) => page.getByRole('region', { name: 'What you can read here' });
const table = (page: Page) =>
  overview(page).getByRole('table', { name: 'Published items by category' });
const row = (page: Page, category: string) =>
  table(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: category }) });
const listingTotal = async (page: Page) =>
  Number((await page.locator('#result-count').innerText()).match(/^(\d+) result/)![1]);

/** meta.total from /api/v1/knowledge, with this page's session. */
async function apiTotal(page: Page, params: Record<string, string> = {}): Promise<number> {
  const query = new URLSearchParams({ pageSize: '1', ...params });
  const res = await page.request.get(`/api/v1/knowledge?${query}`);
  expect(res.ok()).toBe(true);
  return ((await res.json()) as { meta: { total: number } }).meta.total;
}

async function signInAsReader(page: Page) {
  await page.goto('/login');
  const { username, password } = env.credentials('reader');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

test.describe('E2E-08 home overview as anonymous', () => {
  test('[AC-S16-01] counts only public published items and names nothing else', async ({
    page,
  }) => {
    await page.goto('/');
    const section = overview(page);
    await expect(section).toBeVisible();
    const total = await listingTotal(page);
    await expect(section.getByText(new RegExp(`^${total} items in `))).toBeVisible();
    for (const c of seed.categories) {
      const count = await apiTotal(page, { category: c.uuid });
      await expect(row(page, c.name).locator('.kh-overview__count')).toHaveText(String(count));
    }
    for (const item of hidden) {
      await expect(section.getByText(item.title)).toHaveCount(0);
      await expect(section.locator(`a[href="/knowledge/${item.uuid}"]`)).toHaveCount(0);
    }
    await expect(section.getByText(/signed-in/i)).toHaveCount(0);
    await expect(section.locator('.kh-overview__bar-part--restricted')).toHaveCount(0);
  });

  test('[AC-S16-03] a category opens its listing and its newest item opens the item', async ({
    page,
  }) => {
    const category = seed.categories[0]!;
    await page.goto('/');
    const count = Number(await row(page, category.name).locator('.kh-overview__count').innerText());
    const newest = row(page, category.name).locator('.kh-overview__newest a');
    const newestTitle = await newest.innerText();
    await row(page, category.name).getByRole('link', { name: category.name }).click();
    await expect(page).toHaveURL(new RegExp(`category=${category.uuid}`));
    expect(await listingTotal(page)).toBe(count);
    // The listing is newest first: its first card is the overview's newest item.
    await expect(page.locator('#results h3').first()).toHaveText(newestTitle);

    await page.goto('/');
    await row(page, category.name).getByRole('link', { name: newestTitle }).click();
    await expect(page.getByRole('heading', { level: 1, name: newestTitle })).toBeVisible();
  });

  test('[AC-S16-04] the table has headers, and the monthly bars are given in text', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(table(page).getByRole('columnheader')).toHaveText([
      'Category',
      'Items',
      /^Last 12 months /,
      'Newest',
    ]);
    await expect(table(page).getByRole('rowheader')).toHaveCount(seed.categories.length);
    for (const c of seed.categories) {
      const cell = row(page, c.name).locator('td.kh-overview__activity');
      await expect(cell.locator('.kh-overview__strip')).toHaveAttribute('aria-hidden', 'true');
      await expect(cell.locator('.kh-overview__month')).toHaveCount(12);
      await expect(cell.locator('.vf-u-sr-only')).toHaveText(
        /^ ?(None in the last 12 months\.|(\d+ in \w+ \d{4}, )*\d+ in \w+ \d{4}\.)$/,
      );
    }
    await expectNoA11yViolations(page);
  });

  test('[AC-S16-05] the overview is left out once a search, filter or page is chosen', async ({
    page,
  }) => {
    for (const path of [
      `/?q=${seed.searchFixtures.keyword}`,
      `/?category=${seed.categories[0]!.uuid}`,
      '/?page=2',
    ]) {
      await page.goto(path);
      await expect(page.locator('#result-count')).toBeVisible();
      await expect(overview(page)).toHaveCount(0);
    }
  });

  test('[AC-S16-06] at most two tab stops per category, and no motion when reduced', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const stops = await overview(page)
      .locator('a, button, [tabindex]:not([tabindex="-1"])')
      .count();
    expect(stops).toBeLessThanOrEqual(2 * seed.categories.length);
    const animated = await overview(page)
      .locator('*')
      .evaluateAll((els) => els.filter((e) => getComputedStyle(e).animationName !== 'none').length);
    expect(animated).toBe(0);
  });
});

test.describe('E2E-08 home overview as reader', () => {
  test('[AC-S16-02] signed-in-only items are counted, hatched and named per category', async ({
    page,
  }) => {
    await signInAsReader(page);
    await page.goto('/');
    const section = overview(page);
    const total = await listingTotal(page);
    const restricted = await apiTotal(page, { accessLevel: 'restricted' });
    expect(restricted).toBeGreaterThanOrEqual(readerOnly.length);
    await expect(
      section.getByText(
        new RegExp(`^${total} items you can read, ${restricted} of them for signed-in users only,`),
      ),
    ).toBeVisible();
    for (const c of seed.categories) {
      const count = await apiTotal(page, { category: c.uuid, accessLevel: 'restricted' });
      const r = row(page, c.name);
      await expect(r.getByText(`${count} signed-in only`)).toBeVisible();
      await expect(r.locator('.kh-overview__bar-part--restricted')).toHaveCount(1);
    }
    await expect(
      section.getByText('Hatched bars are items for signed-in users only.'),
    ).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
