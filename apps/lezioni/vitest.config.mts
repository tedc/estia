import { defineConfig } from 'vitest/config';

// The check of a presentation (src/) and the command that runs it on files (scripts/).
export default defineConfig({
  test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] },
});
