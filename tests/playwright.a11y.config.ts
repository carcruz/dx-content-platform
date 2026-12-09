import { defineConfig, devices } from '@playwright/test';
import { env } from './support/env.js';

// Accessibility suite (D36, `make test-a11y`): its own config, run and report, separate
// from the E2E journeys (which keep their own axe checks). Same pinned Playwright image.
export default defineConfig({
  testDir: './a11y',
  outputDir: './test-results/a11y',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/a11y' }]],
  globalSetup: './a11y/setup.ts',
  globalTeardown: './a11y/report.ts',
  use: {
    baseURL: env.frontendUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'phone',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
      },
    },
  ],
});
