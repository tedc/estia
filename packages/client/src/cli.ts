import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateClientTypes, type OpenApiDocument } from './generate';

const USAGE = `Generates src/paths.ts from the OpenAPI document of the API.

  pnpm --filter @registro/client generate          from the code, without a running API or database
  pnpm --filter @registro/client generate:from -- --url http://localhost:3001   from a running API (/docs-json)
  pnpm --filter @registro/client generate:from -- --file openapi.json           from a saved document`;

/** Where the generated types go: `src/paths.ts` of this package, also when run from `dist/`. */
const PACKAGE_ROOT = join(__dirname, '..');

async function readDocument(args: string[]): Promise<OpenApiDocument> {
  const url = option(args, '--url');
  if (url) {
    const address = `${url.replace(/\/+$/, '')}/docs-json`;
    const response = await fetch(address);
    if (!response.ok) throw new Error(`${address} answered ${response.status}`);
    return (await response.json()) as OpenApiDocument;
  }
  const file = option(args, '--file');
  if (!file) throw new Error('say where the document is: --url or --file');
  return JSON.parse(readFileSync(file, 'utf8')) as OpenApiDocument;
}

function option(args: string[], name: string): string | undefined {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    process.stdout.write(`${USAGE}\n`);
    return;
  }
  const target = join(PACKAGE_ROOT, 'src', 'paths.ts');
  writeFileSync(target, generateClientTypes(await readDocument(args)));
  process.stdout.write(`written ${target}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n\n${USAGE}\n`);
  process.exitCode = 1;
});
