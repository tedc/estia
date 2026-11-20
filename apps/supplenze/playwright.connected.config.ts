import { defineConfig, devices } from '@playwright/test';

// End-to-end test of «Supplenze» connected to a register of development: the API (built), the web app (for
// the consent page) and the tool, on ports of their own. Needs the local database of
// development, as the web app's e2e (docs/development.md); started by e2e/start-tool.ts.
const API_PORT = Number(process.env.E2E_API_PORT ?? 3201);
const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3200);
const TOOL_PORT = Number(process.env.E2E_TOOL_PORT ?? 3222);
process.env.E2E_API_URL ??= `http://localhost:${API_PORT}`;
process.env.E2E_WEB_URL ??= `http://localhost:${WEB_PORT}`;
process.env.E2E_TOOL_PORT ??= String(TOOL_PORT);

export default defineConfig({
  testDir: './e2e',
  testMatch: 'connected.e2e.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: [
    {
      command: 'node --env-file-if-exists=../../.env ../api/dist/main.js',
      url: `${process.env.E2E_API_URL}/health`,
      reuseExistingServer: false,
      env: {
        PORT: String(API_PORT),
        PUBLIC_API_URL: process.env.E2E_API_URL,
        WEB_ORIGIN: process.env.E2E_WEB_URL,
      },
    },
    {
      command: `pnpm --dir ../web exec next dev --port ${WEB_PORT}`,
      url: process.env.E2E_WEB_URL,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { NEXT_PUBLIC_API_URL: process.env.E2E_API_URL },
    },
    {
      command: 'tsx --env-file-if-exists=../../.env e2e/start-tool.ts',
      url: `http://localhost:${TOOL_PORT}`,
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
