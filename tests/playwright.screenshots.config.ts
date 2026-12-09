import { defineConfig, devices } from '@playwright/test';
import { env } from './support/env.js';

// Documentation screenshots (`make screenshots`): every image in docs/screenshots that shows
// the frontend is taken here from the running stack, so the docs can be refreshed after any
// UI change instead of by hand. Same pinned Playwright image as the other suites.
export default defineConfig({
  testDir: './screenshots',
  outputDir: './test-results/screenshots',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  globalSetup: './screenshots/setup.ts',
  use: {
    baseURL: env.frontendUrl,
    // Bands and cards drawn in place: no frame caught mid-animation.
    contextOptions: { reducedMotion: 'reduce' },
    viewport: { width: 1280, height: 900 },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } },
    },
  ],
});
