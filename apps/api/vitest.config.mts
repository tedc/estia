import { existsSync } from 'node:fs';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

const ROOT_ENV = new URL('../../.env', import.meta.url).pathname;
if (existsSync(ROOT_ENV)) process.loadEnvFile(ROOT_ENV);

// SWC instead of esbuild: Nest's dependency injection needs decorator metadata.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: { globalSetup: ['./test/global-setup.ts'] },
});
