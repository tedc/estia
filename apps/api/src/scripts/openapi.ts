import 'reflect-metadata';
import { writeFileSync } from 'node:fs';
import { openApiDocumentOffline } from '../common/openapi-offline';

/**
 * Writes the OpenAPI document of this code, the one `/docs-json` serves, without a running API
 * or a database: `pnpm --filter @registro/api openapi <file>` (standard output without a file).
 * `packages/client` is generated from it.
 */
async function main(): Promise<void> {
  const json = `${JSON.stringify(await openApiDocumentOffline(), null, 2)}\n`;
  const file = process.argv[2];
  if (file) writeFileSync(file, json);
  else process.stdout.write(json);
}

void main();
