import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { OpenAPIObject } from '@nestjs/swagger';
import { loadConfig } from '../config';
import { createApp } from '../main';
import { buildOpenApiDocument } from './openapi-document';

/**
 * The OpenAPI document of this code without a database: the pools are lazy and nothing queries
 * them while the routes are described, so the addresses below are never contacted (port 9 is
 * the discard port; the name says `test` so that no tool mistakes it for a real database).
 */
export async function openApiDocumentOffline(): Promise<OpenAPIObject> {
  const unreachable = 'postgres://openapi:openapi@127.0.0.1:9/openapi_offline_test';
  const app = await createApp(
    loadConfig({
      DATABASE_URL: unreachable,
      AUTH_DATABASE_URL: unreachable,
      AUTH_SECRET: 'openapi-only-openapi-only-openapi-only',
      STORAGE_LOCAL_DIR: await mkdtemp(join(tmpdir(), 'registro-openapi-')),
      LOG_LEVEL: 'error',
      NODE_ENV: 'test',
    }),
  );
  try {
    return buildOpenApiDocument(app, '0.0.0-dev');
  } finally {
    await app.close();
  }
}
