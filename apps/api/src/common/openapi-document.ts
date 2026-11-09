import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { ModulesContainer } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { type ZodType, z } from 'zod';
import { ZodValidationPipe } from './zod-validation.pipe';

/**
 * The OpenAPI document served at `/docs` (`/docs-json` as JSON), from which `packages/client`
 * is generated. The bodies and queries validated with `ZodValidationPipe` are described with
 * the same contracts schema, so a generated client knows what each route accepts.
 */
export function buildOpenApiDocument(app: NestFastifyApplication, version: string): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Registro API')
    .setVersion(version)
    .addCookieAuth('better-auth.session_token')
    .addBearerAuth()
    .addGlobalParameters({ name: 'x-school-id', in: 'header', required: false })
    .build();
  const document = SwaggerModule.createDocument(app, config);
  describeValidatedInputs(app, document);
  return document;
}

interface RouteArgument {
  index: number;
  data?: unknown;
  pipes?: unknown[];
}

type OpenApiOperation = {
  operationId?: string;
  parameters?: Array<{ name: string; in: string; required?: boolean; schema?: unknown }>;
  requestBody?: unknown;
};

/** Adds request bodies and query parameters from the zod schemas of the route arguments. */
function describeValidatedInputs(app: NestFastifyApplication, document: OpenAPIObject): void {
  const operations = new Map<string, OpenApiOperation>();
  for (const item of Object.values(document.paths)) {
    for (const operation of Object.values(item) as OpenApiOperation[]) {
      if (operation && typeof operation === 'object' && operation.operationId)
        operations.set(operation.operationId, operation);
    }
  }
  for (const module of app.get(ModulesContainer).values()) {
    for (const wrapper of module.controllers.values()) {
      const controller = wrapper.metatype as (new (...args: never[]) => unknown) | null;
      if (!controller) continue;
      for (const method of Object.getOwnPropertyNames(controller.prototype)) {
        const operation = operations.get(`${controller.name}_${method}`);
        if (!operation) continue;
        const args: Record<string, RouteArgument> =
          Reflect.getMetadata(ROUTE_ARGS_METADATA, controller, method) ?? {};
        for (const [key, argument] of Object.entries(args)) {
          const type = Number(key.split(':')[0]);
          const schema = zodSchemaOf(argument);
          if (!schema) continue;
          if (type === RouteParamtypes.BODY && argument.data === undefined) {
            operation.requestBody = {
              required: !schema.safeParse(undefined).success,
              content: { 'application/json': { schema: inputSchema(schema) } },
            };
          } else if (type === RouteParamtypes.QUERY) {
            describeQuery(operation, argument.data, schema);
          }
        }
      }
    }
  }
}

function zodSchemaOf(argument: RouteArgument): ZodType | undefined {
  const pipe = argument.pipes?.find((p) => p instanceof ZodValidationPipe);
  return pipe instanceof ZodValidationPipe ? (pipe.schema as ZodType) : undefined;
}

/** `@Query(pipe)` validates the whole query: one parameter per property of its object. */
function describeQuery(operation: OpenApiOperation, name: unknown, schema: ZodType): void {
  operation.parameters ??= [];
  const parameters = operation.parameters;
  const add = (parameter: string, required: boolean, part: Record<string, unknown>) => {
    const existing = parameters.findIndex((p) => p.in === 'query' && p.name === parameter);
    const described = { name: parameter, in: 'query', required, schema: part };
    if (existing >= 0) parameters[existing] = described;
    else parameters.push(described);
  };
  const json = inputSchema(schema) as {
    type?: string;
    properties?: Record<string, Record<string, unknown>>;
    required?: string[];
  };
  if (typeof name === 'string') {
    add(name, !schema.safeParse(undefined).success, json);
    return;
  }
  for (const [property, part] of Object.entries(json.properties ?? {}))
    add(property, json.required?.includes(property) ?? false, part);
}

/** What a client may send: defaults and optional fields are not required (`io: 'input'`). */
function inputSchema(schema: ZodType): Record<string, unknown> {
  return z.toJSONSchema(schema, { target: 'openapi-3.0', io: 'input' });
}
