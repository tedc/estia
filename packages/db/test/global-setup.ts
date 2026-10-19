import { assertTestDatabase } from '../src/test-guard';
import { rebuildTestDatabase } from '../src/test-support';

export default async function setup(): Promise<void> {
  const appUrl = process.env.TEST_DATABASE_URL;
  const ownerUrl = process.env.TEST_MIGRATION_DATABASE_URL;
  const authUrl = process.env.TEST_AUTH_DATABASE_URL;
  if (!appUrl || !ownerUrl || !authUrl) return;
  assertTestDatabase(appUrl);
  assertTestDatabase(authUrl);
  await rebuildTestDatabase(ownerUrl);
}
