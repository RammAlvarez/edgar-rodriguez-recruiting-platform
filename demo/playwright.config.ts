import { defineConfig } from '@playwright/test';

/**
 * The guided demo (demo/README.md). Stories run one at a time, in order, in the presenter's own Chrome window
 * (demo/lib/browser.mjs, reached over CDP), so there is no browser project here and no baseURL: stories use absolute URLs.
 */
export default defineConfig({
  testDir: './stories',
  testMatch: '*.demo.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // A presenter may wait as long as they like at «Continuar ▶».
  timeout: process.env.DEMO_PAUSE === '1' ? 0 : 180_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  outputDir: './test-results',
  globalSetup: './stories/global-setup.ts',
  use: {
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
});
