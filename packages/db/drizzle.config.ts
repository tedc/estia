import { defineConfig } from 'drizzle-kit';

// Only `generate` is used: migrations are reviewed SQL files, applied by src/migrate.ts.
// Never `push`, never a shadow database (see docs/rules/database.md).
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './drizzle',
});
