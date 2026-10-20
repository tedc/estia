import { ASSESSMENT_KINDS as CONTRACT_ASSESSMENT_KINDS } from '@registro/contracts';
import { ASSESSMENT_KINDS } from '@registro/domain';
import { describe, expect, it } from 'vitest';

// contracts depends on zod only, so it repeats the vocabularies of the domain: they must match.
describe('contracts repeat the domain vocabularies of the modules', () => {
  it('has the same assessment kinds', () => {
    expect([...CONTRACT_ASSESSMENT_KINDS]).toEqual([...ASSESSMENT_KINDS]);
  });
});
