import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createDemoSchool } from './demo-school';

// The tests read the root .env like the API does (database URLs and the cookie secret); in CI the
// variables come from the job.
const envFile = join(__dirname, '..', '..', '..', '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

/** A fresh invented school for every run, so tests never depend on what an earlier run left. */
export default async function globalSetup(): Promise<void> {
  const demo = await createDemoSchool();
  writeFileSync(join(__dirname, '.demo-school.json'), JSON.stringify(demo, null, 2));
}
