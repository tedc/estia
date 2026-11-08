import {
  AgendaSchema,
  ClientStudentSchema,
  GradeSchema,
  StudentOverviewSchema,
} from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

/** Every key of a schema, nested ones included, as JSON Schema writes them. */
function keysOf(schema: z.ZodType): string[] {
  const keys: string[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) for (const item of node) walk(item);
    else if (node && typeof node === 'object')
      for (const [key, value] of Object.entries(node)) {
        if (key === 'properties' && value && typeof value === 'object')
          keys.push(...Object.keys(value));
        walk(value);
      }
  };
  walk(z.toJSONSchema(schema, { unrepresentable: 'any' }));
  return keys;
}

// PRV-2: points, answers and corrections stay with the tool or the proposal; what students and
// families read (the grade, the overview, the agenda) has no place for them. The e2e test
// (prv-2.e2e.test.ts) checks the responses too, with a database.
describe('only the final grade leaves a proposal', () => {
  it.each([
    ['GradeSchema', GradeSchema],
    ['StudentOverviewSchema', StudentOverviewSchema],
    ['AgendaSchema', AgendaSchema],
  ] as const)('%s has no points', (_name, schema) => {
    const keys = keysOf(schema);
    expect(keys.length).toBeGreaterThan(0);
    for (const forbidden of ['points', 'maxPoints', 'answers'])
      expect(keys).not.toContain(forbidden);
  });

  it('gives the tool the names of the students and nothing else', () => {
    expect(Object.keys(ClientStudentSchema.shape).sort()).toEqual([
      'familyName',
      'givenName',
      'id',
    ]);
  });
});
