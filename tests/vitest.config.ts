import { defineConfig } from 'vitest/config';

// Stack suites run against the live Compose stack (`make up` first).
export default defineConfig({
  test: {
    include: ['integration/**/*.test.ts', 'contract/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Suites share one stack; run files serially so mutating tests cannot race.
    fileParallelism: false,
    reporters: ['default'],
  },
});
