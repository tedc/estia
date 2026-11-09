import { describe, expect, it } from 'vitest';
import { generateClientTypes, type OpenApiDocument, typeOf } from './generate';

const document: OpenApiDocument = {
  info: { title: 'Registro API', version: '1.2.3' },
  paths: {
    '/students/{id}': {
      parameters: [],
      get: {
        operationId: 'StudentsController_get',
        summary: 'Uno studente',
        parameters: [
          { name: 'x-school-id', in: 'header', required: false, schema: {} },
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'on', in: 'query', required: false, schema: { type: 'string' } },
        ],
        responses: {
          '200': {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    status: { type: 'string', enum: ['active', 'left'] },
                    note: { type: 'string', nullable: true },
                  },
                  required: ['id', 'status'],
                  additionalProperties: false,
                },
              },
            },
          },
        },
      },
    },
    '/students': {
      post: {
        operationId: 'StudentsController_create',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { kind: { type: 'string', enum: ['a', 'b'] } },
                required: ['kind'],
              },
            },
          },
        },
        responses: { '201': {} },
      },
    },
  },
};

describe('generateClientTypes', () => {
  const output = generateClientTypes(document);

  it('writes one entry per path and method, sorted, with the operation id', () => {
    expect(output.indexOf("'/students'")).toBeLessThan(output.indexOf("'/students/{id}'"));
    expect(output).toContain("operationId: 'StudentsController_get';");
    expect(output).toContain('// Registro API 1.2.3');
    expect(output).toContain('/** Uno studente */');
  });

  it('keeps path and query parameters, never the headers', () => {
    expect(output).toContain('path: {\n        id: string;\n      };');
    expect(output).toContain('query: {\n        on?: string;\n      };');
    expect(output).not.toContain('x-school-id');
  });

  it('leaves enumerated values open in answers and exact in what is sent', () => {
    expect(output).toContain("status: 'active' | 'left' | (string & {});");
    expect(output).toContain("kind: 'a' | 'b';");
    expect(output).toContain('note?: string | null;');
  });

  it('types an undescribed answer as unknown and a missing body as never', () => {
    const create = output.slice(output.indexOf("'/students': {"));
    expect(create).toContain('response: unknown;');
    expect(output).toContain('body: never;');
  });
});

describe('a binary body', () => {
  it('becomes bytes when the body is application/octet-stream only', () => {
    const output = generateClientTypes({
      paths: {
        '/attachments': {
          post: {
            operationId: 'AttachmentsController_upload',
            requestBody: {
              required: true,
              content: {
                'application/octet-stream': { schema: { type: 'string', format: 'binary' } },
              },
            },
            responses: {},
          },
        },
      },
    });
    expect(output).toContain('body: Blob | ArrayBuffer | Uint8Array;');
  });
});

describe('typeOf', () => {
  it('reads unions, intersections, arrays, records and references', () => {
    expect(
      typeOf(
        { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'integer' } }] },
        'input',
        '',
      ),
    ).toBe('string | Array<number>');
    expect(
      typeOf(
        { allOf: [{ oneOf: [{ type: 'string' }, { type: 'number' }] }, { type: 'string' }] },
        'input',
        '',
      ),
    ).toBe('(string | number) & string');
    expect(typeOf({ type: 'object', additionalProperties: { type: 'boolean' } }, 'input', '')).toBe(
      'Record<string, boolean>',
    );
    expect(typeOf({ $ref: '#/components/schemas/Grade' }, 'output', '')).toBe(
      "Components['schemas']['Grade']",
    );
    expect(typeOf({}, 'output', '')).toBe('unknown');
    expect(typeOf({ type: 'string', nullable: true, enum: ['x', null] }, 'input', '')).toBe(
      "'x' | null",
    );
  });

  it('keeps descriptions as comments without closing them early', () => {
    const type = typeOf(
      {
        type: 'object',
        properties: { a: { type: 'string', description: "l'ora */ fine" } },
        required: ['a'],
      },
      'input',
      '',
    );
    expect(type).toContain("/** l'ora *\\/ fine */");
  });
});
