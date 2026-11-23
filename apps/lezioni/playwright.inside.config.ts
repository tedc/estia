import { defineConfig, devices } from '@playwright/test';

// End-to-end test of «Lezioni» inside the register (LEZ-7): the static build published with
// NEXT_PUBLIC_REGISTER_SESSION_API_URL, served as it would be. No database and no register of
// development: the session's API lives on a port nobody listens on, and the test answers in its
// place with the drawer in memory (e2e/fake-session.ts, e2e/fake-drawer.ts).
const PORT = Number(process.env.E2E_INSIDE_PORT ?? 3242);
const SESSION = process.env.E2E_FAKE_SESSION ?? 'http://localhost:3243';
process.env.E2E_INSIDE_URL ??= `http://localhost:${PORT}`;
process.env.E2E_FAKE_SESSION = SESSION;

export default defineConfig({
  testDir: './e2e',
  testMatch: '*.e2e.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: process.env.E2E_INSIDE_URL,
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    trace: 'retain-on-failure',
    acceptDownloads: true,
    ...devices['Desktop Chrome'],
  },
  webServer: {
    // Next 16.4.2 stops a first build with a security notice and passes on the second (TOOL-0).
    command: `(pnpm exec next build || pnpm exec next build) && node ../../scripts/serve-static.mjs out ${PORT}`,
    url: process.env.E2E_INSIDE_URL,
    reuseExistingServer: false,
    timeout: 300_000,
    env: { NEXT_PUBLIC_REGISTER_SESSION_API_URL: SESSION },
  },
});
