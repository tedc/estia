import { describe, expect, it } from 'vitest';
import {
  checkEnrollmentEnd,
  missingColumns,
  readClass,
  readDate,
  readGuardianRow,
  readStudentRow,
  rolloverPlan,
  teachingSource,
  withdrawalEffect,
} from './secretariat';

describe('checkEnrollmentEnd', () => {
  const base = {
    startsOn: '2026-09-15',
    endsOn: null,
    newEnd: '2026-11-30',
    reason: 'withdrawn' as const,
    destination: null,
  };
  it('ends an open enrollment, after it started, with a destination for a transfer', () => {
    expect(checkEnrollmentEnd(base)).toEqual({ ok: true });
    expect(checkEnrollmentEnd({ ...base, endsOn: '2026-10-01' })).toMatchObject({
      reason: 'already_ended',
    });
    expect(checkEnrollmentEnd({ ...base, newEnd: '2026-09-01' })).toMatchObject({
      reason: 'end_before_start',
    });
    expect(checkEnrollmentEnd({ ...base, reason: 'transferred' })).toMatchObject({
      reason: 'destination_required',
    });
  });
});

describe('rolloverPlan', () => {
  it('promotes, makes repeat, lets the fifth year leave, keeps the undecided pending', () => {
    const classes = [
      { id: 'c4b', level: 4, section: 'B', courseId: null, campusId: null },
      { id: 'c5a', level: 5, section: 'A', courseId: null, campusId: null },
    ];
    const plan = rolloverPlan(classes, [
      { studentId: 'giulia', classGroupId: 'c4b', outcome: 'admitted' },
      { studentId: 'luca', classGroupId: 'c4b', outcome: 'not_admitted' },
      { studentId: 'marco', classGroupId: 'c4b', outcome: 'suspended_judgement' },
      { studentId: 'sara', classGroupId: 'c4b', outcome: 'admitted_in_september' },
      { studentId: 'anna', classGroupId: 'c5a', outcome: 'admitted' },
      { studentId: 'piero', classGroupId: 'c5a', outcome: 'year_not_valid' },
    ]);
    expect(plan.classes.map((c) => `${c.level}${c.section}`)).toEqual(['4B', '5A', '5B']);
    expect(plan.moves).toEqual([
      { studentId: 'giulia', level: 5, section: 'B', repeats: false },
      { studentId: 'luca', level: 4, section: 'B', repeats: true },
      { studentId: 'sara', level: 5, section: 'B', repeats: false },
      { studentId: 'piero', level: 5, section: 'A', repeats: true },
    ]);
    expect(plan.graduating).toEqual(['anna']);
    expect(plan.pending).toEqual(['marco']);
  });
});

describe('import rows', () => {
  it('reads Italian dates and classes', () => {
    expect(readDate('14/03/2010')).toBe('2010-03-14');
    expect(readDate('31/02/2010')).toBeNull();
    expect(readClass('4ª b')).toEqual({ level: 4, section: 'B' });
    expect(readClass('6A')).toBeNull();
  });
  it('lists every problem of a row', () => {
    expect(
      readStudentRow({
        cognome: 'Verdi',
        nome: '',
        data_nascita: 'ieri',
        codice_fiscale: 'X',
        classe: '4B',
      }),
    ).toEqual({
      ok: false,
      errors: ['nome mancante', 'data di nascita non valida', 'codice fiscale non valido'],
    });
    expect(
      readGuardianRow({
        codice_fiscale_studente: 'VRDGLI10C54D612X',
        email: 'a@b.it',
        nome: 'Mamma',
        parentela: 'madre',
      }),
    ).toMatchObject({ ok: true, value: { relationship: 'mother' } });
    expect(missingColumns('teachers', ['email'])).toEqual(['nome']);
  });
});

describe('withdrawalEffect', () => {
  it('by 15 March: not scrutinised, not a repeater; later: scrutinised with the year not valid', () => {
    expect(withdrawalEffect('2027-03-15', '2026-09-01')).toBe('not_repeating');
    expect(withdrawalEffect('2026-12-01', '2026-09-01')).toBe('not_repeating');
    expect(withdrawalEffect('2027-03-16', '2026-09-01')).toBe('scrutinised_year_invalid');
    expect(withdrawalEffect('2027-03-20', '2026-09-01', '03-31')).toBe('not_repeating');
  });
});

describe('teachingSource', () => {
  const old = [
    { id: 'a', level: 3, section: 'B' },
    { id: 'b', level: 4, section: 'B' },
    { id: 'c', level: 5, section: 'A' },
  ];

  it('takes the class one level below in the same section, else the same class', () => {
    expect(teachingSource({ level: 4, section: 'B' }, old)?.id).toBe('a');
    expect(teachingSource({ level: 5, section: 'B' }, old)?.id).toBe('b');
    expect(teachingSource({ level: 5, section: 'A' }, old)?.id).toBe('c');
    expect(teachingSource({ level: 1, section: 'C' }, old)).toBeNull();
  });
});
