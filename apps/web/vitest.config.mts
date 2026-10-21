import { defineConfig } from 'vitest/config';

// Unit tests of the web helpers only; the end-to-end tests run with Playwright (e2e/).
export default defineConfig({ test: { include: ['src/**/*.test.ts'] } });
