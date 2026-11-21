import { defineConfig, devices } from '@playwright/test';

// End-to-end tests of the web app against a real API and the local development database.
// Each run creates a new invented school (e2e/demo-school.ts). See docs/development.md.
const API_PORT = Number(process.env.E2E_API_PORT ?? 3101);
const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3100);
process.env.E2E_API_URL ??= `http://localhost:${API_PORT}`;
process.env.E2E_WEB_URL ??= `http://localhost:${WEB_PORT}`;

export default defineConfig({
  testDir: './e2e',
  testMatch: '*.e2e.ts',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: process.env.E2E_WEB_URL,
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 900 } },
      testIgnore: ['phone.e2e.ts', 'judgements.e2e.ts'],
      // Runs after the whole desktop project, whatever its results.
      teardown: 'desktop-last',
    },
    {
      // Files that add data the others would see (judgements.e2e.ts adds a primaria class to the
      // demo teacher, listed first by every class list): they run once the rest is done.
      name: 'desktop-last',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 900 } },
      testMatch: 'judgements.e2e.ts',
    },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
      testMatch: 'phone.e2e.ts',
    },
  ],
  webServer: [
    {
      // The API built with `pnpm --filter @registro/api build`, reading the root .env if there is
      // one (in CI the variables come from the job).
      command: 'node --env-file-if-exists=../../.env ../api/dist/main.js',
      url: `${process.env.E2E_API_URL}/health`,
      reuseExistingServer: true,
      env: {
        PORT: String(API_PORT),
        PUBLIC_API_URL: process.env.E2E_API_URL,
        WEB_ORIGIN: process.env.E2E_WEB_URL,
        // Every test signs in from the same address, more than 30 times a minute: the limit per
        // address (SEC-3) is not what these tests try; the counter per account stays as it is.
        SIGN_IN_RATE_LIMIT: process.env.SIGN_IN_RATE_LIMIT ?? '1000',
      },
    },
    {
      // CI serves the production build (`E2E_WEB_COMMAND=start`, after `next build`).
      command:
        process.env.E2E_WEB_COMMAND === 'start'
          ? `next start --port ${WEB_PORT}`
          : `next dev --port ${WEB_PORT}`,
      url: process.env.E2E_WEB_URL,
      reuseExistingServer: true,
      timeout: 120_000,
      env: { NEXT_PUBLIC_API_URL: process.env.E2E_API_URL },
    },
  ],
});
