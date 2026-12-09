import { defineConfig, devices } from '@playwright/test';
import { env } from './support/env.js';

// E2E runs inside the pinned Playwright image (see Makefile `test-e2e`),
// so browsers and rendering are identical locally and in CI.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: env.frontendUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
