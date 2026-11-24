import type { ExitClearanceStudent } from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import { clearanceGroups, clearanceText } from './class-exit-clearance';

const row = (over: Partial<ExitClearanceStudent>): ExitClearanceStudent => ({
  studentId: 'stu_1',
  givenName: 'Anna',
  familyName: 'Neri',
  status: 'must_stay',
  reason: 'no_visto',
  away: null,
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

  it('never counts among those who stay a student absent or already gone', () => {
    const groups = clearanceGroups([
      row({ studentId: 'stu_stay' }),
      row({ studentId: 'stu_absent', away: 'absent' }),
      row({ studentId: 'stu_left', away: 'left' }),
      row({ studentId: 'stu_go', status: 'may_leave', reason: 'adult' }),
    ]);
    expect(groups.stay.map((r) => r.studentId)).toEqual(['stu_stay']);
    expect(groups.leave.map((r) => r.studentId)).toEqual(['stu_go']);
    expect(groups.away.map((r) => r.studentId)).toEqual(['stu_absent', 'stu_left']);
  });
});
