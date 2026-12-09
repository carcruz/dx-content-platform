import { expect, test, type Page } from '@playwright/test';
import { expectNoA11yViolations } from '../support/a11y.js';
import { env } from '../support/env.js';
import { categoryId, seed, visibleTo } from '../support/seed.js';

// E2E-08 (docs/specs/testing-strategy.md): the home-page overview, spec S14, AC-S14-01..06.
// Seed items are checked by title; counts are compared with the listing on the same page,
// so items other suites publish meanwhile do not break the run.

const publicItems = visibleTo('anonymous');
const readerOnly = visibleTo('reader').filter((i) => i.accessLevel === 'restricted');
const hidden = seed.items.filter((i) => i.accessLevel === 'restricted' || i.status === 'draft');

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const overview = (page: Page) => page.getByRole('region', { name: /^Everything published/ });
const bands = (page: Page) => page.getByTestId('gel').locator('a.kh-gel__band');
const listingTotal = async (page: Page) =>
  Number((await page.locator('#result-count').innerText()).match(/^(\d+) result/)![1]);

async function signInAsReader(page: Page) {
  await page.goto('/login');
  const { username, password } = env.credentials('reader');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

test.describe('E2E-08 home overview as anonymous', () => {
  test('[AC-S14-01] draws one band per public published item and nothing else', async ({
    page,
  }) => {
    await page.goto('/');
    const section = overview(page);
    await expect(section).toBeVisible();
    await expect(bands(page)).toHaveCount(await listingTotal(page));
    for (const item of publicItems) {
      await expect(
        section.getByRole('link', { name: new RegExp(`^${esc(item.title)}, `) }),
      ).toHaveCount(1);
    }
    await section.getByText('Show the overview as a table').click();
    for (const item of hidden) {
      await expect(section.getByText(item.title)).toHaveCount(0);
      await expect(section.locator(`a[href="/knowledge/${item.uuid}"]`)).toHaveCount(0);
    }
    await expect(section.getByText(/signed-in/i)).toHaveCount(0);
  });

  test('[AC-S14-03] a lane heading filters the listing and a band opens its item', async ({
    page,
  }) => {
    await page.goto('/');
    const item = publicItems[0]!;
    const lane = overview(page).getByRole('heading', {
      level: 3,
      name: new RegExp(`^${item.category} \\d+ item`),
    });
    const count = Number((await lane.innerText()).match(/\d+/)![0]);
    await lane.getByRole('link').click();
    await expect(page).toHaveURL(new RegExp(`category=${categoryId(item.category)}`));
    expect(await listingTotal(page)).toBe(count);

    await page.goto('/');
    await overview(page)
      .getByRole('link', { name: new RegExp(`^${esc(item.title)}, `) })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: item.title })).toBeVisible();
  });

  test('[AC-S14-04] the table lists the same items as the chart', async ({ page }) => {
    await page.goto('/');
    const section = overview(page);
    await section.getByText('Show the overview as a table').click();
    const table = section.getByRole('table');
    await expect(table.getByRole('row')).toHaveCount((await bands(page).count()) + 1);
    const chartHrefs = await bands(page).evaluateAll((as) =>
      as.map((a) => a.getAttribute('href')).sort(),
    );
    const tableHrefs = await table
      .getByRole('link')
      .evaluateAll((as) => as.map((a) => a.getAttribute('href')).sort());
    expect(tableHrefs).toEqual(chartHrefs);
    await expectNoA11yViolations(page);
  });

  test('[AC-S14-05] the overview is left out once a search, filter or page is chosen', async ({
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

  test('[AC-S14-06] focus on a band names it in the caption; the skip link passes the chart', async ({
    page,
  }) => {
    await page.goto('/');
    const caption = page.getByTestId('gel-caption');
    const first = bands(page).first();
    await first.focus();
    await expect(caption).toContainText((await first.getAttribute('data-title'))!);

    await page.getByRole('link', { name: 'Skip the overview' }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#results$/);
    await page.keyboard.press('Tab');
    await expect(page.locator('#results :focus')).toHaveCount(1);
  });

  test('[AC-S14-06] with reduced motion the bands do not animate', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const animation = await bands(page)
      .first()
      .evaluate((a) => getComputedStyle(a.parentElement!).animationName);
    expect(animation).toBe('none');
  });
});

test.describe('E2E-08 home overview as reader', () => {
  test('[AC-S14-02] signed-in-only items are hatched bands named "signed-in only"', async ({
    page,
  }) => {
    await signInAsReader(page);
    await page.goto('/');
    const section = overview(page);
    await expect(bands(page)).toHaveCount(await listingTotal(page));
    for (const item of readerOnly) {
      const band = section.getByRole('link', {
        name: new RegExp(`^${esc(item.title)}, .*, signed-in only$`),
      });
      await expect(band).toHaveCount(1);
      await expect(band).toHaveClass(/kh-gel__band--restricted/);
    }
    const restrictedCount = await section.locator('a.kh-gel__band--restricted').count();
    await expect(
      section.getByText(`${restrictedCount} of them for signed-in users only`),
    ).toBeVisible();
    await expect(section.getByText('Hatched bands are for signed-in users only.')).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
