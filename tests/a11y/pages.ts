import type { Page } from '@playwright/test';
import { sample, seed } from '../support/seed.js';

// Every page and state the frontend can show, per role (D36). The accessibility suite
// audits each one at desktop and phone width. Add a row when a page or state is added.

export type A11yRole = 'anonymous' | 'reader' | 'editor';

export interface PageCase {
  name: string;
  role: A11yRole;
  path: string;
  /** Puts the page in the state to audit, after it has loaded. */
  prepare?: (page: Page) => Promise<void>;
  /** Also run the keyboard checks (skip link, focus visible, no trap) on this page. */
  keyboard?: boolean;
}

const publicItem = seed.items.find(
  (i) => i.accessLevel === 'public' && i.status === 'published' && i.featuredImage,
)!;
const restricted = sample('restricted', 'published');
const draft = sample('public', 'draft');
const { keyword, noResultsKeyword } = seed.searchFixtures;
const firstCategory = seed.categories[0]!;

const hideTips = async (page: Page) => {
  await page.context().addCookies([{ name: 'kh_tips_hidden', value: 'visitor', url: page.url() }]);
  await page.reload();
};

const submitEmpty = (button: string) => async (page: Page) => {
  await page.getByRole('button', { name: button }).click();
  await page.locator('[aria-invalid="true"]').first().waitFor();
};

export const PAGES: PageCase[] = [
  // Visitor
  { role: 'anonymous', name: 'Home with welcome tips and overview', path: '/', keyboard: true },
  { role: 'anonymous', name: 'Home, tips hidden', path: '/', prepare: hideTips },
  {
    role: 'anonymous',
    name: 'Home, overview as a table',
    path: '/',
    prepare: async (page) => {
      await page.getByText('Show the overview as a table').click();
      await page.getByRole('table').waitFor();
    },
  },
  { role: 'anonymous', name: 'Search results', path: `/?q=${keyword}` },
  {
    role: 'anonymous',
    name: 'Search and category filter',
    path: `/?q=${keyword}&category=${firstCategory.uuid}`,
  },
  { role: 'anonymous', name: 'No results', path: `/?q=${noResultsKeyword}` },
  { role: 'anonymous', name: 'Second page of results', path: '/?page=2' },
  {
    role: 'anonymous',
    name: 'Item detail',
    path: `/knowledge/${publicItem.uuid}`,
    keyboard: true,
  },
  {
    role: 'anonymous',
    name: 'Signed-in only item, sign-in prompt',
    path: `/knowledge/${restricted.uuid}`,
  },
  { role: 'anonymous', name: 'Not found', path: '/knowledge/00000000-0000-4000-8000-000000000000' },
  { role: 'anonymous', name: 'Sign in', path: '/login', keyboard: true },
  {
    role: 'anonymous',
    name: 'Sign in, form errors',
    path: '/login',
    prepare: submitEmpty('Sign in'),
  },
  { role: 'anonymous', name: 'API reference', path: '/api-docs' },
  // Reader
  { role: 'reader', name: 'Home with welcome tips and overview', path: '/', keyboard: true },
  { role: 'reader', name: 'Signed-in only item', path: `/knowledge/${restricted.uuid}` },
  { role: 'reader', name: 'Editor page, no access', path: '/editor' },
  // Editor
  { role: 'editor', name: 'Manage content', path: '/editor', keyboard: true },
  { role: 'editor', name: 'Manage content, drafts', path: '/editor?show=draft' },
  { role: 'editor', name: 'Manage content, no match', path: `/editor?q=${noResultsKeyword}` },
  { role: 'editor', name: 'Create content', path: '/editor/new', keyboard: true },
  {
    role: 'editor',
    name: 'Create content, form errors',
    path: '/editor/new',
    prepare: submitEmpty('Save draft'),
  },
  { role: 'editor', name: 'Edit content', path: `/editor/${draft.uuid}/edit` },
  { role: 'editor', name: 'Draft with editor bar', path: `/knowledge/${draft.uuid}` },
  { role: 'editor', name: 'Save confirmation', path: `/knowledge/${draft.uuid}?saved=updated` },
];

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
