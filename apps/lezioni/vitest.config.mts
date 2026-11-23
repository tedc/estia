import { defineConfig } from 'vitest/config';

// The check of a presentation (src/), the command that runs it on files (scripts/), the canvas and
// its themes rendered to markup (no browser); the real layout is tried with Playwright (e2e/).
export default defineConfig({
  test: { include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'scripts/**/*.test.ts'] },
});
