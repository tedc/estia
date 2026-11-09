import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateClientTypes, type OpenApiDocument } from '@registro/client';
import { describe, expect, it } from 'vitest';
import { openApiDocumentOffline } from './openapi-offline';

const PATHS = join(__dirname, '../../../../packages/client/src/paths.ts');

/** No database: the document comes from the code, the pools are never contacted. */
describe('the OpenAPI document and the generated client', () => {
  it('describes the bodies and queries validated with ZodValidationPipe', async () => {
    const document = await openApiDocumentOffline();
    const createYear = document.paths['/school-years']?.post;
    expect(createYear?.requestBody).toMatchObject({
      required: true,
      content: { 'application/json': { schema: { required: ['label', 'startsOn', 'endsOn'] } } },
    });
    const page = document.paths['/me/communications/page']?.get?.parameters ?? [];
    // A default is not required of the client: the input side of the schema.
    expect(page).toContainEqual(expect.objectContaining({ name: 'limit', required: false }));
  });

  it('packages/client/src/paths.ts matches the API: else `pnpm --filter @registro/client generate`', async () => {
    const generated = generateClientTypes((await openApiDocumentOffline()) as OpenApiDocument);
    expect(
      generated === readFileSync(PATHS, 'utf8'),
      'packages/client/src/paths.ts is out of date: run `pnpm --filter @registro/client generate`',
    ).toBe(true);
  });
});
