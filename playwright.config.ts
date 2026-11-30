import { defineConfig, devices } from '@playwright/test';
import * as dotenv from 'dotenv';

// The e2e account's login (E2E_EMAIL / E2E_PASSWORD), written by
// scripts/create-e2e-user.ts. Git-ignored; values already in the environment win.
dotenv.config({ path: '.env.e2e.local', quiet: true });

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './e2e',
  /* Run tests sequentially — the Next.js dev server is single-threaded and
   * struggles under concurrent load, causing page.goto timeouts when all 7
   * tests fire at once. Sequential execution keeps the server responsive. */
  fullyParallel: false,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry flaky tests once locally, twice on CI */
  retries: process.env.CI ? 2 : 1,
  /* Single worker — one test at a time */
  workers: 1,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: 'html',
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL: 'http://localhost:3000',

    /* Global navigation timeout — dev server can be slow under load */
    navigationTimeout: 30000,

    /* Global action timeout */
    actionTimeout: 15000,

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  /* Run your local dev server before starting the tests */
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },
});
