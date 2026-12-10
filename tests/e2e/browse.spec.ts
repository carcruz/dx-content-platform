import { expect, test, type Page } from '@playwright/test';
import { expectNoA11yViolations } from '../support/a11y.js';
import { categoryId, seed, visibleTo, type SeedItem } from '../support/seed.js';

// E2E-01 (docs/specs/testing-strategy.md): anonymous browse, search, filter, paginate,
// open detail. Spec S09, AC-S09-01..06, 08, 09. Expectations come from the seed fixture,
// so the suite runs unchanged against the API mock (API_MOCK=1) and the real CMS.

const PAGE_SIZE = 9;
const publicItems = visibleTo('anonymous');
const newestFirst = [...publicItems].sort((a, b) => b.publishedDate.localeCompare(a.publishedDate));
const { keyword, noResultsKeyword } = seed.searchFixtures;
const matches = (item: SeedItem, q: string) =>
  `${item.title} ${item.summary}`.toLowerCase().includes(q.toLowerCase());

const resultCount = (page: Page) => page.locator('#result-count');
const cards = (page: Page) =>
  page.getByRole('list', { name: 'Knowledge content' }).getByRole('article');
const cardTitles = (page: Page) => cards(page).getByRole('heading', { level: 3 });

async function search(page: Page, q: string) {
  await page.getByLabel('Search', { exact: true }).fill(q);
  await page.getByRole('button', { name: 'Search' }).click();
}

test.describe('first-run tips (D34)', () => {
  test('a visitor can hide the welcome tips; they stay hidden and can come back', async ({
    page,
  }) => {
    await page.goto(`/?q=${keyword}`);
    const tips = page.getByRole('region', { name: /New here\?/ });
    await expect(tips).toBeVisible();
    await expect(tips.getByRole('link', { name: 'sign in' })).toHaveAttribute('href', '/login');
    await tips.getByRole('button', { name: 'Hide these tips' }).click();
    await expect(tips).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`q=${keyword}`)); // the search is not lost

    await page.reload();
    await expect(page.getByRole('region', { name: /New here\?/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Show welcome tips again' }).click();
    await expect(page.getByRole('region', { name: /New here\?/ })).toBeVisible();
  });

  test('hiding the tips works without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/');
    await page.getByRole('button', { name: 'Hide these tips' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('region', { name: /New here\?/ })).toHaveCount(0);
    await context.close();
  });
});

test.describe('E2E-01 browse as anonymous', () => {
  test('[AC-S09-01] the listing shows title, summary, image, category, owner and date', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(resultCount(page)).toContainText(`${publicItems.length} results`);
    await expect(cards(page)).toHaveCount(Math.min(PAGE_SIZE, publicItems.length));

    // Default sort is newest first; check every field on the first card.
    const first = newestFirst[0]!;
    const card = cards(page).first();
    await expect(card.getByRole('heading', { level: 3 })).toHaveText(first.title);
    await expect(card).toContainText(first.summary.slice(0, 40));
    await expect(card).toContainText(first.category);
    await expect(card).toContainText(first.contentOwner);
    await expect(card.locator(`time[datetime="${first.publishedDate}"]`)).toBeVisible();

    // A seeded item with a featured image shows it; on a card it is decorative (alt=""),
    // because the linked title already names the item.
    const withImage = newestFirst.slice(0, PAGE_SIZE).find((i) => i.featuredImage)!;
    const image = page.getByRole('article').filter({ hasText: withImage.title }).locator('img');
    await expect(image).toBeVisible();
    await expect(image).toHaveAttribute('alt', '');
    await expectNoA11yViolations(page);
  });

  test('[AC-S09-02] searching the seed keyword shows the expected count and puts q in the URL', async ({
    page,
  }) => {
    await page.goto('/');
    await search(page, keyword);
    await expect(page).toHaveURL(new RegExp(`[?&]q=${keyword}`));
    await expect(resultCount(page)).toContainText(
      `${seed.searchFixtures.expected.anonymous} results`,
    );
    const expected = publicItems.filter((i) => matches(i, keyword)).map((i) => i.title);
    await expect(cardTitles(page)).toHaveText(
      newestFirst.filter((i) => expected.includes(i.title)).map((i) => i.title),
    );
  });

  test('[AC-S09-03] a search with no results shows a helpful empty state', async ({ page }) => {
    await page.goto(`/?q=${noResultsKeyword}`);
    await expect(resultCount(page)).toContainText('0 results');
    await expect(
      page.getByRole('heading', { name: `No content matches “${noResultsKeyword}”` }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await page.getByRole('link', { name: 'Clear search', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(resultCount(page)).toContainText(`${publicItems.length} results`);
  });

  test('[AC-S09-04] a category link under the search filters in one click and keeps q', async ({
    page,
  }) => {
    await page.goto(`/?q=${keyword}`);
    const cats = page.getByRole('navigation', { name: 'Categories' });
    await cats.getByRole('link', { name: 'Research' }).click();
    await expect(page).toHaveURL(new RegExp(`q=${keyword}&category=${categoryId('Research')}`));
    const expected = newestFirst.filter((i) => i.category === 'Research' && matches(i, keyword));
    await expect(cardTitles(page)).toHaveText(expected.map((i) => i.title));
  });

  test('[AC-S09-12] the chosen chip turns the filter off, and All is current without one', async ({
    page,
  }) => {
    await page.goto(`/?q=${keyword}`);
    const cats = page.getByRole('navigation', { name: 'Categories' });
    await expect(cats.getByRole('link', { name: 'All' })).toHaveAttribute('aria-current', 'page');
    await cats.getByRole('link', { name: 'Research' }).click();
    await expect(page).toHaveURL(new RegExp(`category=${categoryId('Research')}`));
    await expect(cats.getByRole('link', { name: 'All' })).not.toHaveAttribute('aria-current');
    const chosen = cats.getByRole('link', { name: 'Research, selected. Remove filter' });
    await expect(chosen).toContainText('✕');
    await expectNoA11yViolations(page);

    await chosen.click();
    await expect(page).toHaveURL(new RegExp(`/\\?q=${keyword}$`));
    await expect(cats.getByRole('link', { name: 'All' })).toHaveAttribute('aria-current', 'page');
    const all = newestFirst.filter((i) => matches(i, keyword));
    await expect(resultCount(page)).toContainText(`${all.length} result`);
  });

  test('[AC-S09-04] the category filter narrows results, keeps q, and clears back', async ({
    page,
  }) => {
    const research = categoryId('Research');
    await page.goto(`/?q=${keyword}`);
    await page.getByLabel('Category').selectOption({ label: 'Research' });
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page).toHaveURL(new RegExp(`q=${keyword}`));
    await expect(page).toHaveURL(new RegExp(`category=${research}`));
    const expected = newestFirst.filter((i) => i.category === 'Research' && matches(i, keyword));
    await expect(resultCount(page)).toContainText(
      `${expected.length} ${expected.length === 1 ? 'result' : 'results'}`,
    );
    await expect(cardTitles(page)).toHaveText(expected.map((i) => i.title));

    // Clearing the filter keeps the keyword.
    await page.getByLabel('Category').selectOption({ label: 'All categories' });
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(resultCount(page)).toContainText(
      `${seed.searchFixtures.expected.anonymous} results`,
    );

    // A category on its own, then cleared: back to the full list.
    await page.goto(`/?category=${research}`);
    const inResearch = publicItems.filter((i) => i.category === 'Research');
    await expect(resultCount(page)).toContainText(`${inResearch.length} results`);
    await page.getByRole('link', { name: 'Clear search and filters' }).click();
    await expect(resultCount(page)).toContainText(`${publicItems.length} results`);
  });

  test('[AC-S09-05] pagination moves between pages and marks the current page', async ({
    page,
  }) => {
    test.skip(publicItems.length <= PAGE_SIZE, 'seed fits on one page');
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Pagination' });
    await expect(nav.locator('[aria-current="page"]')).toHaveText(/1/);
    await nav.getByRole('link', { name: 'Next page' }).click();
    await expect(page).toHaveURL(/[?&]page=2/);
    await expect(nav.locator('[aria-current="page"]')).toHaveText(/2/);
    await expect(cardTitles(page)).toHaveText(
      newestFirst.slice(PAGE_SIZE, PAGE_SIZE * 2).map((i) => i.title),
    );
    await nav.getByRole('link', { name: 'Page 1' }).click();
    await expect(nav.locator('[aria-current="page"]')).toHaveText(/1/);
  });

  test('[AC-S09-05] search, filter and pagination work with JavaScript disabled', async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/');
    await page.getByLabel('Search', { exact: true }).fill(keyword);
    await page.getByLabel('Category').selectOption({ label: 'Research' });
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page).toHaveURL(new RegExp(`q=${keyword}&category=${categoryId('Research')}`));
    await expect(cardTitles(page)).toHaveText(
      newestFirst
        .filter((i) => i.category === 'Research' && matches(i, keyword))
        .map((i) => i.title),
    );

    if (publicItems.length > PAGE_SIZE) {
      await page.goto('/');
      await page
        .getByRole('navigation', { name: 'Pagination' })
        .getByRole('link', { name: 'Next page' })
        .click();
      await expect(page).toHaveURL(/[?&]page=2/);
      await expect(
        page.getByRole('navigation', { name: 'Pagination' }).locator('[aria-current="page"]'),
      ).toHaveText(/2/);
    }
    await context.close();
  });

  test('[AC-S09-06] the detail page shows body, image, tags and last-updated date', async ({
    page,
  }) => {
    // An item on the first page, so the journey starts from the listing.
    const item = newestFirst.slice(0, PAGE_SIZE).find((i) => i.featuredImage && i.tags.length)!;
    await page.goto('/');
    await page.locator('#results').getByRole('link', { name: item.title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/knowledge/${item.uuid}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(item.title);
    await expect(page.getByRole('img', { name: item.featuredImage!.alt })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Background' })).toBeVisible();
    const tags = page.getByRole('complementary').getByRole('listitem');
    await expect(tags).toHaveText(item.tags);
    await expect(page.locator('dt', { hasText: 'Last updated' })).toBeVisible();
    await expect(page.locator('dd time[datetime]').last()).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('the detail page lists more in the same category and links back to the results', async ({
    page,
  }) => {
    await page.goto('/');
    await search(page, keyword);
    const item = newestFirst.find((i) => matches(i, keyword))!;
    await page.getByRole('link', { name: item.title }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(item.title);

    const others = newestFirst.filter((i) => i.category === item.category && i.uuid !== item.uuid);
    const related = page.getByRole('region', { name: `More in ${item.category}` });
    await expect(related.getByRole('listitem')).toHaveCount(Math.min(others.length, 3));

    await page.getByRole('link', { name: '← Back to results' }).click();
    await expect(page).toHaveURL(new RegExp(`/\\?q=${keyword}$`));
    await expect(resultCount(page)).toContainText(
      `${seed.searchFixtures.expected.anonymous} results`,
    );
  });

  test('[AC-S09-06] the detail page links the supporting PDF', async ({ page }) => {
    const item = publicItems.find((i) => i.supportingDocument)!;
    await page.goto(`/knowledge/${item.uuid}`);
    const download = page.getByRole('link', { name: /^Download .+\.pdf/ });
    await expect(download).toHaveAttribute('href', /\/api\/v1\/files\//);
  });

  test('[AC-S09-08] a missing id shows the 404 page with status 404', async ({ page }) => {
    const response = await page.goto('/knowledge/00000000-0000-4000-8000-000000000000');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('[AC-S09-09] skip link and landmarks are in place', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skip).toBeFocused();
    await skip.press('Enter');
    await expect(page.locator('main#main-content')).toBeFocused();
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('contentinfo')).toHaveCount(1);
    await expect(page.getByRole('search')).toHaveCount(1);
    await expectNoA11yViolations(page);
  });
});

test.describe('API reference', () => {
  test('[AC-S13-04] /api-docs renders the contract offline and is accessible', async ({ page }) => {
    const requested: string[] = [];
    page.on('request', (req) => requested.push(req.url()));
    const res = await page.goto('/api-docs');
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Knowledge Hub API');
    await expect(page.getByRole('heading', { name: /GET \/knowledge$/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'KnowledgeSummary' })).toBeVisible();
    const origin = new URL(page.url()).origin;
    expect(
      requested.filter((url) => !url.startsWith(origin)),
      'no requests leave the site',
    ).toEqual([]);
    await expectNoA11yViolations(page);
  });
});
