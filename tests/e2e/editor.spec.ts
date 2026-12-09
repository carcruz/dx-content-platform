import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoA11yViolations } from '../support/a11y.js';
import { env, type SignedInRole } from '../support/env.js';
import { png } from '../support/files.js';
import { unpublishTestItems } from '../support/cleanup.js';
import { api } from '../support/http.js';
import { categoryId, sample } from '../support/seed.js';

// E2E-03..07 (docs/specs/testing-strategy.md), spec S10. Items created here are `[test] …`.

// Leaves no published [test] items behind for other suites and reruns.
test.afterAll(() => unpublishTestItems('e2e'));

const restricted = sample('restricted', 'published');
const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const imageFile = { name: 'square.png', mimeType: 'image/png', buffer: png(12, 8) };

async function signIn(page: Page, role: SignedInRole, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
  const { username, password } = env.credentials(role);
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

const header = (page: Page) => page.getByRole('banner');

/** Fills every required field of the create form with valid values. */
async function fillValid(page: Page, title: string) {
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Summary').fill('Created by the E2E editor journey.');
  await page.getByLabel('Body').fill('<p>Body written in the browser.</p>');
  await page.getByLabel('Category').selectOption({ label: 'Research' });
  await page.getByLabel('Tags').fill('e2e, genomics');
  await page.getByLabel('Content owner').fill('QA Team');
  await page.getByLabel('Published date').fill('2026-12-09');
  await page.getByRole('radio', { name: /Public/ }).check();
  await page.getByRole('radio', { name: /^Published/ }).check();
}

test.describe('E2E-03 reader', () => {
  test('[AC-S10-01] [AC-S10-02] [AC-S10-09] signs in, sees restricted content, gets 403 on the editor', async ({
    page,
  }) => {
    await page.goto('/login');
    await expectNoA11yViolations(page);
    await signIn(page, 'reader', `/knowledge/${restricted.uuid}`);
    await expect(page).toHaveURL(`/knowledge/${restricted.uuid}`);
    await expect(page.getByRole('heading', { level: 1, name: restricted.title })).toBeVisible();
    await expect(header(page).getByTestId('user-name')).toHaveText('reader');
    await expect(header(page).getByRole('link', { name: 'New content' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^Edit/ })).toHaveCount(0);
    // Editor-only parts never show for a reader (the UI reflects the role).
    await expect(page.getByRole('complementary', { name: 'Editor view' })).toHaveCount(0);

    // First-run tips (D34): the reader learns what signing in added.
    await page.goto('/');
    await expect(
      page.getByRole('region', { name: 'You are signed in, so you can read more' }),
    ).toBeVisible();
    await expectNoA11yViolations(page);

    const response = await page.goto('/editor/new');
    expect(response?.status()).toBe(403);
    await expect(
      page.getByRole('heading', { level: 1, name: 'You do not have access to this page' }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('[AC-S10-01] an invalid login is announced and keeps the username', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Username').fill('reader');
    await page.getByLabel('Password', { exact: true }).fill('wrong-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.locator('#login-alert')).toHaveText('The username or password is incorrect.');
    await expect(page.getByLabel('Username')).toHaveValue('reader');
    await expect(page).toHaveURL(/\/login/);
    await expectNoA11yViolations(page);
  });

  test('[AC-S10-02] anonymous visitors to /editor/new are sent to sign in', async ({ page }) => {
    await page.goto('/editor/new');
    await expect(page).toHaveURL(`/login?next=${encodeURIComponent('/editor/new')}`);
    await signIn(page, 'editor', '/editor/new');
    await expect(page).toHaveURL('/editor/new');
    await expect(page.getByRole('heading', { level: 1, name: 'New content' })).toBeVisible();
  });
});

test.describe('E2E-04 editor creates content', () => {
  test('[AC-S10-03] [AC-S10-09] an empty submit shows a focused error summary, no request', async ({
    page,
  }) => {
    await signIn(page, 'editor', '/editor/new');
    await expect(page.getByRole('heading', { level: 1, name: 'New content' })).toBeVisible();
    await expectNoA11yViolations(page);
    const writes: string[] = [];
    page.on('request', (r) => {
      if (r.method() !== 'GET' && r.url().includes('/api/v1/')) writes.push(r.url());
    });
    await page.getByLabel('Title').fill('');
    await page.getByRole('button', { name: 'Save draft' }).click();
    const summary = page.getByTestId('error-summary');
    await expect(summary).toBeFocused();
    await expect(summary.getByRole('heading')).toContainText('problems with this form');
    await expect(summary.getByRole('link', { name: 'Enter a title' })).toBeVisible();
    await expect(page.getByLabel('Title')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Title')).toHaveAccessibleDescription(/Enter a title/);
    await summary.getByRole('link', { name: 'Enter a summary' }).click();
    await expect(page.getByLabel('Summary')).toBeFocused();
    expect(writes).toEqual([]);
    await expectNoA11yViolations(page);
  });

  test('[AC-S10-07] an image without alt text blocks the submit with an inline error', async ({
    page,
  }) => {
    await signIn(page, 'editor', '/editor/new');
    await fillValid(page, `[test] e2e no alt ${unique()}`);
    await page.getByLabel('Image file').setInputFiles(imageFile);
    await expect(page.getByRole('img', { name: 'Preview of the chosen image' })).toBeVisible();
    await page.getByRole('button', { name: 'Publish' }).click();
    await expect(page.getByTestId('error-summary')).toBeFocused();
    await expect(page.getByLabel('Image alt text')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Image alt text')).toHaveAccessibleDescription(
      /Describe the image/,
    );
    await expect(page).toHaveURL('/editor/new');
  });

  test('[AC-S10-04] a server 422 (stale category) shows on the category field', async ({
    page,
  }) => {
    await signIn(page, 'editor', '/editor/new');
    await fillValid(page, `[test] e2e stale category ${unique()}`);
    // Simulates a category deleted after the form loaded.
    await page.getByLabel('Category').evaluate((select: HTMLSelectElement) => {
      select.options[1]!.value = '00000000-0000-4000-8000-000000000000';
      select.selectedIndex = 1;
    });
    await page.getByRole('button', { name: 'Publish' }).click();
    await expect(page.getByTestId('error-summary')).toBeFocused();
    await expect(page.getByLabel('Category')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Category')).toHaveAccessibleDescription(/No category/);
    await expectNoA11yViolations(page);
  });

  test('[AC-S10-05] a valid create with an image leads to the new item with its alt text', async ({
    page,
  }) => {
    const title = `[test] e2e create ${unique()}`;
    await signIn(page, 'editor', '/editor/new');
    await fillValid(page, title);
    await page.getByLabel('Image file').setInputFiles(imageFile);
    await page.getByLabel('Image alt text').fill('A small grey rectangle');
    const submit = page.getByRole('button', { name: 'Publish' });
    await submit.click();
    await expect(page).toHaveURL(/\/knowledge\/[0-9a-f-]{36}\?saved=created$/);
    // The confirmation names the action, says who can read it, takes focus, offers next steps.
    const notice = page.getByRole('heading', { level: 2, name: 'Published' });
    await expect(notice).toBeFocused();
    await expect(page.getByText('is live. Everyone can read it.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to Manage content' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.getByRole('img', { name: 'A small grey rectangle' })).toBeVisible();
    await expectNoA11yViolations(page);
  });
});

test.describe('editor dashboard (S10 stretch)', () => {
  test('[AC-S10-02] lists every item, drafts included, with edit links', async ({ page }) => {
    await signIn(page, 'editor', '/editor');
    await expect(page.getByRole('heading', { level: 1, name: 'Manage content' })).toBeVisible();
    const tips = page.getByRole('region', { name: 'How publishing works' });
    await expect(tips.getByRole('link', { name: 'Create a draft' })).toHaveAttribute(
      'href',
      '/editor/new',
    );
    await expect(page.getByRole('table')).toContainText('Draft');
    await expect(page.getByRole('link', { name: /^Edit / }).first()).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('filters by status with counts, and searches', async ({ page }) => {
    await signIn(page, 'editor', '/editor');
    const filters = page.getByRole('navigation', { name: 'Filter by status' });
    const draftsLink = filters.getByRole('link', { name: /^Drafts \d+$/ });
    // Other tests add [test] drafts while the suite runs, so read the count from the page.
    const count = Number((await draftsLink.textContent())!.replace(/\D/g, ''));
    expect(count).toBeGreaterThan(0);
    await draftsLink.click();
    await expect(page).toHaveURL(/\/editor\?show=draft$/);
    await expect(filters.getByRole('link', { name: /^Drafts/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const table = page.getByRole('table');
    await expect(table.getByRole('row')).toHaveCount(Math.min(count, 25) + 1); // + header row
    await expect(table).not.toContainText('Published');

    const draft = sample('public', 'draft');
    await page.getByLabel('Search titles and summaries').fill(draft.title.slice(0, 12));
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page).toHaveURL(/show=draft&q=/);
    await expect(table).toContainText(draft.title);
    await expectNoA11yViolations(page);
  });
});

test.describe('E2E-05 editor unpublishes', () => {
  test('[AC-S10-06] edit is prefilled; switching to Draft hides the item from anonymous users', async ({
    page,
    browser,
  }) => {
    const title = `[test] e2e edit ${unique()}`;
    const created = await api<{ data: { id: string } }>('/knowledge', {
      as: 'editor',
      method: 'POST',
      body: {
        title,
        summary: 'Will be unpublished by E2E-05.',
        body: '<p>Published first.</p>',
        categoryId: categoryId('Research'),
        contentOwner: 'QA Team',
        publishedAt: '2026-12-09',
        accessLevel: 'public',
        status: 'published',
      },
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    const anonymous = await browser.newPage();
    expect((await anonymous.goto(`/knowledge/${id}`))?.status()).toBe(200);

    await signIn(page, 'editor', `/knowledge/${id}`);
    await page.getByRole('link', { name: /^Edit/ }).click();
    await expect(page).toHaveURL(`/editor/${id}/edit`);
    await expect(page.getByLabel('Title')).toHaveValue(title);
    await expect(page.getByLabel('Content owner')).toHaveValue('QA Team');
    await expect(page.getByRole('radio', { name: /^Published/ })).toBeChecked();
    await page.getByRole('radio', { name: /^Draft/ }).check();
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page).toHaveURL(`/knowledge/${id}?saved=updated`);
    await expect(page.getByRole('heading', { level: 2, name: 'Draft saved' })).toBeFocused();
    await expect(page.getByText('Draft', { exact: true }).first()).toBeVisible();
    // A draft is not published yet, so its date is labelled as the date it is meant to go out.
    await expect(page.locator('dt', { hasText: 'Publish date' })).toBeVisible();
    // Back on the page later, editors see who can open it (nobody but editors, for a draft).
    await page.goto(`/knowledge/${id}`);
    await expect(page.getByRole('complementary', { name: 'Editor view' })).toContainText(
      'Only editors can see this page.',
    );

    expect((await anonymous.goto(`/knowledge/${id}`))?.status()).toBe(404);
    await anonymous.goto(`/?q=${encodeURIComponent('e2e edit')}`);
    await expect(anonymous.getByRole('link', { name: title })).toHaveCount(0);
    await anonymous.close();
  });
});

test.describe('E2E-06 reader signs out', () => {
  test('[AC-S06-04] signing out clears the session; restricted items ask to sign in again', async ({
    page,
    context,
  }) => {
    await signIn(page, 'reader', `/knowledge/${restricted.uuid}`);
    await expect(page.getByRole('heading', { level: 1, name: restricted.title })).toBeVisible();
    const before = (await context.cookies()).find((c) => c.name === 'kh_session');
    expect(before?.httpOnly).toBe(true);
    await header(page).getByRole('button', { name: 'Sign out' }).click();
    await expect(header(page).getByRole('link', { name: 'Sign in' })).toBeVisible();
    expect((await context.cookies()).find((c) => c.name === 'kh_session')).toBeUndefined();
    await page.goto(`/knowledge/${restricted.uuid}`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sign in to view this content' }),
    ).toBeVisible();
  });
});

test.describe('E2E-07 keyboard only', () => {
  /** Presses Tab until `target` has focus, checking that every stop shows a focus ring. */
  async function tabTo(page: Page, target: Locator) {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const visible = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return true;
        const s = getComputedStyle(el);
        return (s.outlineStyle !== 'none' && s.outlineWidth !== '0px') || s.boxShadow !== 'none';
      });
      expect(visible, 'focused element has a visible focus indicator').toBe(true);
      if (await target.evaluate((el) => el === document.activeElement)) return;
    }
    throw new Error('target never received focus');
  }

  test('[AC-S10-08] sign in and create content with the keyboard; focus always visible', async ({
    page,
  }) => {
    const title = `[test] e2e keyboard ${unique()}`;
    const { username, password } = env.credentials('editor');
    await page.goto(`/login?next=${encodeURIComponent('/editor/new')}`);
    await tabTo(page, page.getByLabel('Username'));
    await page.keyboard.type(username);
    await tabTo(page, page.getByLabel('Password', { exact: true }));
    await page.keyboard.type(password);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/editor/new');

    const typeInto = async (label: string, text: string) => {
      await tabTo(page, page.getByLabel(label));
      await page.keyboard.type(text);
    };
    await typeInto('Title', title);
    await typeInto('Summary', 'Entered with the keyboard only.');
    await typeInto('Body', '<p>Keyboard body.</p>');
    await tabTo(page, page.getByLabel('Category'));
    await page.keyboard.press('ArrowDown');
    await typeInto('Tags', 'keyboard');
    await typeInto('Content owner', 'QA Team');
    await tabTo(page, page.getByRole('radio', { name: /Public/ }));
    await tabTo(page, page.getByRole('radio', { name: /Draft/ }));
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: /^Published/ })).toBeChecked();
    await tabTo(page, page.getByRole('button', { name: 'Publish' }));
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/knowledge\/[0-9a-f-]{36}\?saved=created$/);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  });
});
