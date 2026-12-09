import { expect, test } from '@playwright/test';

// Harness check (Wave 0): the browser can reach the frontend. Real journeys
// (E2E-01..07, docs/specs/testing-strategy.md) are added by the QA lane.
test('frontend serves the home page', async ({ page }) => {
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
