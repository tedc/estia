import * as contracts from '@registro/contracts';
import * as domain from '@registro/domain';
import { describe, expect, it } from 'vitest';

// contracts depends on zod only, so it repeats the vocabularies of the domain: they must match.
describe('contracts repeat the domain vocabularies of the modules', () => {
  it.each([
    ['ASSESSMENT_KINDS', contracts.ASSESSMENT_KINDS, domain.ASSESSMENT_KINDS],
    ['COMMUNICATION_SCOPES', contracts.COMMUNICATION_SCOPES, domain.COMMUNICATION_SCOPES],
    ['CLASS_AUDIENCES', contracts.CLASS_AUDIENCES, domain.CLASS_AUDIENCES],
    ['STUDENT_PLAN_KINDS', contracts.STUDENT_PLAN_KINDS, domain.STUDENT_PLAN_KINDS],
    ['SIGNATURE_ROLES', contracts.SIGNATURE_ROLES, domain.SIGNATURE_ROLES],
    ['OUT_OF_CLASS_KINDS', contracts.OUT_OF_CLASS_KINDS, domain.OUT_OF_CLASS_KINDS],
    [
      'ATTENDANCE_AUTHORISATIONS',
      contracts.ATTENDANCE_AUTHORISATIONS,
      domain.ATTENDANCE_AUTHORISATIONS,
    ],
  ] as const)('has the same %s', (_name, inContracts, inDomain) => {
    expect([...inContracts]).toEqual([...inDomain]);
  });
});
