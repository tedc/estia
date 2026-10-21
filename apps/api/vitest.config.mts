import { existsSync } from 'node:fs';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

const ROOT_ENV = new URL('../../.env', import.meta.url).pathname;
if (existsSync(ROOT_ENV)) process.loadEnvFile(ROOT_ENV);

// SWC instead of esbuild: Nest's dependency injection needs decorator metadata.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  // End-to-end suites build a school through the API in `beforeAll`: on a busy machine that takes
  // longer than vitest's defaults (10 s for hooks, 5 s for tests), and the suite fails for nothing.
  test: { globalSetup: ['./test/global-setup.ts'], hookTimeout: 60_000, testTimeout: 30_000 },
});
