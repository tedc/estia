import { defineConfig, devices } from '@playwright/test';

// End-to-end tests of «Verifica» as it is published: the static build (`out/`) served as GitHub
// Pages would, on a port of its own. No database and no register of development: the register
// the build points at lives on ports nobody listens on, and the test answers in its place
// (e2e/fake-register.ts), so the whole connection (consent, PKCE token, proposals) is exercised.
const TOOL_PORT = Number(process.env.E2E_TOOL_PORT ?? 3230);
const FAKE_API = process.env.E2E_FAKE_API ?? 'http://localhost:3231';
const FAKE_WEB = process.env.E2E_FAKE_WEB ?? 'http://localhost:3232';
// Inside the register (TOOL-3, TOOL-49): the session's API, answered by the test too. Nobody
// answers it in the tests of the tool alone, which then stays alone, as when no session is open.
const FAKE_SESSION = process.env.E2E_FAKE_SESSION ?? 'http://localhost:3233';
process.env.E2E_TOOL_URL ??= `http://localhost:${TOOL_PORT}`;
process.env.E2E_FAKE_API = FAKE_API;
process.env.E2E_FAKE_WEB = FAKE_WEB;
process.env.E2E_FAKE_SESSION = FAKE_SESSION;

export default defineConfig({
  testDir: './e2e',
  testMatch: '*.e2e.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    trace: 'retain-on-failure',
    acceptDownloads: true,
    ...devices['Desktop Chrome'],
  },
  webServer: {
    // Next 16.4.2 stops one build out of two on a security notice (an upgrade still to do, see
    // INTEGRATION-NOTES.md): the second try goes through.
    command: `(pnpm exec next build || pnpm exec next build) && node ../../scripts/serve-static.mjs out ${TOOL_PORT}`,
    url: process.env.E2E_TOOL_URL,
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      NEXT_PUBLIC_REGISTER_API_URL: FAKE_API,
      NEXT_PUBLIC_REGISTER_WEB_URL: FAKE_WEB,
      NEXT_PUBLIC_REGISTER_CLIENT_ID: 'apc_e2everifica',
      NEXT_PUBLIC_REGISTER_SESSION_API_URL: FAKE_SESSION,
    },
  },
});
