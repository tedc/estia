import { defineConfig, devices } from '@playwright/test';

// End-to-end test of «Orario» alone (TOOL-1): no register, no database. The static site as it is
// published (`next build`, then `out/` served like GitHub Pages) on a port of its own.
const PORT = Number(process.env.E2E_ALONE_PORT ?? 3230);
process.env.E2E_ALONE_URL ??= `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  testMatch: '*.alone.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: process.env.E2E_ALONE_URL,
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    trace: 'retain-on-failure',
    acceptDownloads: true,
    ...devices['Desktop Chrome'],
  },
  webServer: {
    // Next 16.4.2 stops a first build with a security notice and passes on the second (TOOL-0).
    command: `(pnpm exec next build || pnpm exec next build) && node ../../scripts/serve-static.mjs out ${PORT}`,
    url: process.env.E2E_ALONE_URL,
    reuseExistingServer: false,
    // Built without the settings of a register (none in .env.local): the tool works alone.
    timeout: 300_000,
  },
});
