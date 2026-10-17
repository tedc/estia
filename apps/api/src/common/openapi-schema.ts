import { type ZodType, z } from 'zod';

/** A contracts schema as an OpenAPI 3.0 schema object, for `@ApiOkResponse({ schema })`. */
export function openApiSchema(schema: ZodType): Record<string, unknown> {
  return z.toJSONSchema(schema, { target: 'openapi-3.0' });
}
