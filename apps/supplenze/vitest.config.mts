import { defineConfig } from 'vitest/config';

// Unit tests of the tool and of its pages rendered to markup (no browser); the end-to-end test
// of the connection to the register runs with Playwright (e2e/).
export default defineConfig({
  test: { include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
});
