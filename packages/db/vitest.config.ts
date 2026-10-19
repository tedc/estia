import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// The database suites need TEST_DATABASE_URL / TEST_MIGRATION_DATABASE_URL; take them from the
// repo-root .env when present (CI sets them directly).
const ROOT_ENV = new URL('../../.env', import.meta.url).pathname;
if (existsSync(ROOT_ENV)) process.loadEnvFile(ROOT_ENV);

export default defineConfig({
  test: {
    // Migrates the test database once, before suites that run in parallel.
    globalSetup: ['./test/global-setup.ts'],
  },
});
