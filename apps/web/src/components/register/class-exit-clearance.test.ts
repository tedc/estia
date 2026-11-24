import type { ExitClearanceStudent } from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import { clearanceText } from './class-exit-clearance';

const row = (over: Partial<ExitClearanceStudent>): ExitClearanceStudent => ({
  studentId: 'stu_1',
  givenName: 'Anna',
  familyName: 'Neri',
  status: 'must_stay',
  reason: 'no_visto',
  guardianName: null,
  vistoAt: null,
  paperVisto: null,
  ...over,
});
const names = (id: string) => (id === 'usr_t' ? 'Prof. Rossi' : 'Sconosciuto');

describe('clearance of a class early exit (SUB-10)', () => {
  it('says in words why a student stays or may leave', () => {
    expect(clearanceText(row({}), names)).toBe('Manca il visto della famiglia');
    expect(clearanceText(row({ status: 'may_leave', reason: 'adult' }), names)).toBe('Maggiorenne');
  });

  it('names who took the visto and when', () => {
    expect(
      clearanceText(
        row({
          status: 'may_leave',
          reason: 'family_visto',
          guardianName: 'Mamma Neri',
          vistoAt: '2026-11-24T07:10:00.000Z',
        }),
        names,
      ),
    ).toBe('Visto nel registro: Mamma Neri alle 08:10');
    expect(
      clearanceText(
        row({
          status: 'may_leave',
          reason: 'family_visto_on_paper',
          paperVisto: { id: 'cxv_1', recordedAt: '2026-11-24T08:00:00.000Z', recordedBy: 'usr_t' },
        }),
        names,
      ),
    ).toBe('Visto sul diario: registrato da Prof. Rossi alle 09:00');
  });

  it('shows a reason the web does not know yet as it is', () => {
    expect(clearanceText(row({ reason: 'new_reason' }), names)).toBe('new_reason');
  });
});
