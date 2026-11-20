import { defineConfig, devices } from '@playwright/test';

// End-to-end test of «Supplenze» alone, as it is published: the static export (`pnpm build`
// writes out/) served on a port of its own, no register, no database. The test with the register
// is playwright.connected.config.ts (needs the local database of development).
const PORT = Number(process.env.E2E_TOOL_PORT ?? 3221);

export default defineConfig({
  testDir: './e2e',
  testMatch: 'alone.e2e.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: `node ../../scripts/serve-static.mjs out ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
});
