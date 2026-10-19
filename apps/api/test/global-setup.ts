import { rebuildTestDatabase } from '@registro/db';

export default async function setup(): Promise<void> {
  const ownerUrl = process.env.TEST_MIGRATION_DATABASE_URL;
  if (ownerUrl) await rebuildTestDatabase(ownerUrl);
}
