import { describe, expect, it } from 'vitest';
import {
  adultPlanSignersOf,
  checkPlanMeasures,
  checkPlanSections,
  DEFAULT_PLAN_DEADLINES,
  DEFAULT_PLAN_REMINDER_DAYS,
  DEFAULT_PLAN_REMINDER_TO,
  DEFAULT_PLAN_SIGN_NOTICE_POLICY,
  dueDateInYear,
  isMonthDay,
  knownPlanKinds,
  measuresInForce,
  milestoneStatus,
  nextPlanVersion,
  PLAN_APPROVING_BODY,
  PLAN_REMINDER_RECIPIENTS,
  PLAN_SECTIONS,
  type PlanVersionRef,
  planAccess,
  planDeadlines,
  planMilestones,
  planSignerRole,
  planSigners,
  planSignNotified,
  reminderDue,
  reminderRecipientsFor,
} from './student-plans';

describe('PLAN_SECTIONS', () => {
  it('has unique keys for each kind', () => {
    for (const sections of Object.values(PLAN_SECTIONS)) {
      const keys = sections.map((s) => s.key);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it('follows the twelve numbered sections of the national PEI model', () => {
    const numbered = PLAN_SECTIONS.pei.filter((s) => /^\d+\./.test(s.title));
    expect(numbered.map((s) => Number.parseInt(s.title, 10))).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
  });

  it('includes compensatory tools and dispensatory measures in the PDP', () => {
    expect(PLAN_SECTIONS.pdp.map((s) => s.key)).toEqual(
      expect.arrayContaining(['strumenti_compensativi', 'misure_dispensative']),
    );
  });
});

describe('checkPlanSections', () => {
  it('accepts a draft with some sections of the model', () => {
    expect(checkPlanSections('pei', { quadro_informativo: { text: 'Testo' } })).toEqual({
      ok: true,
    });
    expect(checkPlanSections('pdp', {})).toEqual({ ok: true });
  });

  it('refuses a section of another model or an invented one', () => {
    expect(checkPlanSections('pdp', { quadro_informativo: { text: 'x' } })).toEqual({
      ok: false,
      reason: 'unknown_section',
      key: 'quadro_informativo',
    });
    expect(checkPlanSections('pei', { diagnosi: { text: 'x' } })).toMatchObject({ ok: false });
  });
});

describe('nextPlanVersion', () => {
  it('starts at 1 and follows the highest version', () => {
    expect(nextPlanVersion([])).toBe(1);
    expect(nextPlanVersion([1, 3, 2])).toBe(4);
  });
});

describe('planAccess', () => {
  it('lets the administration and the class council write, guardians read', () => {
    expect(planAccess('admin')).toBe('write');
    expect(planAccess('teacher')).toBe('write');
    expect(planAccess('guardian')).toBe('read');
  });

  it('keeps everyone else out, the student included', () => {
    expect(planAccess('self')).toBe('none');
    expect(planAccess('self', 'pei')).toBe('none');
    expect(planAccess('none')).toBe('none');
  });

  it('lets the student read their own PFP, approved by the class council', () => {
    expect(planAccess('self', 'pfp')).toBe('read');
    expect(planAccess('none', 'pfp')).toBe('none');
    expect(PLAN_APPROVING_BODY.pfp).toBe('class_council');
    expect(PLAN_SECTIONS.pfp.map((s) => s.key)).toEqual(
      expect.arrayContaining(['frequenza_assenze', 'verifiche_programmate', 'didattica_distanza']),
    );
  });

  it('lets the student read their own PFI', () => {
    expect(planAccess('self', 'pfi')).toBe('read');
    expect(planAccess('none', 'pfi')).toBe('none');
  });
});

describe('plan measures', () => {
  const measure = (
    kind: 'compensatory' | 'dispensatory',
    text: string,
    subjectId: string | null = null,
  ) => ({
    kind,
    text,
    subjectId,
  });

  it('checks the list', () => {
    expect(checkPlanMeasures([measure('compensatory', 'Mappe concettuali')])).toEqual({ ok: true });
    expect(checkPlanMeasures([measure('compensatory', '  ')])).toEqual({
      ok: false,
      reason: 'empty_measure',
    });
    expect(
      checkPlanMeasures([
        measure('dispensatory', 'Lettura ad alta voce'),
        measure('dispensatory', 'lettura ad alta voce'),
      ]),
    ).toEqual({ ok: false, reason: 'duplicate_measure' });
    expect(
      checkPlanMeasures(Array.from({ length: 61 }, (_, i) => measure('compensatory', `m${i}`))),
    ).toEqual({
      ok: false,
      reason: 'too_many_measures',
    });
  });

  it('takes the latest version of the latest year, per kind, filtered by subject', () => {
    const version = (
      id: string,
      kind: 'pei' | 'pdp',
      v: number,
      yearStartsOn: string,
      measures: PlanVersionRef['measures'],
      approved = false,
    ): PlanVersionRef => ({ id, kind, version: v, yearStartsOn, measures, approved });
    const { plans, measures } = measuresInForce(
      [
        version('pln_old', 'pdp', 3, '2025-09-01', [measure('compensatory', 'Vecchia')]),
        version('pln_1', 'pdp', 1, '2026-09-01', [measure('compensatory', 'Prima')]),
        version('pln_2', 'pdp', 2, '2026-09-01', [
          measure('compensatory', 'Calcolatrice', 'sbj_math'),
          measure('dispensatory', 'Niente dettatura'),
          measure('compensatory', 'Sintesi vocale', 'sbj_art'),
        ]),
      ],
      'sbj_math',
    );
    expect(plans.map((p) => p.id)).toEqual(['pln_2']);
    expect(measures.map((m) => m.text)).toEqual(['Calcolatrice', 'Niente dettatura']);
    expect(measures[0]?.planKind).toBe('pdp');
  });

  it('prefers the latest approved version, a draft only when nothing is approved', () => {
    const v = (id: string, version: number, approved: boolean, yearStartsOn = '2026-09-01') => ({
      id,
      kind: 'pei' as const,
      version,
      yearStartsOn,
      measures: [],
      approved,
    });
    expect(measuresInForce([v('a', 1, true), v('b', 2, false)]).plans.map((p) => p.id)).toEqual([
      'a',
    ]);
    expect(
      measuresInForce([v('old', 4, true, '2025-09-01'), v('a', 1, true), v('b', 2, true)]).plans[0]
        ?.id,
    ).toBe('b');
    expect(measuresInForce([v('a', 1, false), v('b', 2, false)]).plans[0]?.id).toBe('b');
  });
});

describe('plan deadlines', () => {
  it('keeps the school’s own dates and the defaults elsewhere', () => {
    expect(planDeadlines({ peiInitial: '11-15', pdpInitial: null })).toEqual({
      ...DEFAULT_PLAN_DEADLINES,
      peiInitial: '11-15',
    });
    expect(isMonthDay('10-31')).toBe(true);
    expect(isMonthDay('02-29')).toBe(false);
    expect(isMonthDay('13-01')).toBe(false);
  });

  it('places a month and day inside the school year', () => {
    expect(dueDateInYear('2026-09-01', '10-31')).toBe('2026-10-31');
    expect(dueDateInYear('2026-09-01', '01-31')).toBe('2027-01-31');
    expect(dueDateInYear('2026-09-01', '06-30')).toBe('2027-06-30');
  });

  it('asks a PFI approval only in the first year of a vocational course', () => {
    const base = {
      yearStartsOn: '2026-09-01',
      deadlines: DEFAULT_PLAN_DEADLINES,
      pei: false,
      pdp: false,
    };
    expect(planMilestones({ ...base, vocationalLevel: 1 })).toEqual([
      { kind: 'pfi', stage: 'initial', dueOn: '2027-01-31' },
      { kind: 'pfi', stage: 'final_review', dueOn: '2027-06-30' },
    ]);
    expect(planMilestones({ ...base, vocationalLevel: 3 }).map((m) => m.stage)).toEqual([
      'final_review',
    ]);
    expect(planMilestones({ ...base, vocationalLevel: null })).toEqual([]);
    expect(
      planMilestones({ ...base, pei: true, pdp: true, vocationalLevel: null }).map(
        (m) => `${m.kind}.${m.stage}`,
      ),
    ).toEqual(['pei.initial', 'pdp.initial', 'pei.interim_review', 'pei.final_review']);
  });

  it('tells met, late, open and missed', () => {
    expect(milestoneStatus('2026-10-31', '2026-10-20', '2026-12-01')).toBe('done');
    expect(milestoneStatus('2026-10-31', '2026-11-03', '2026-12-01')).toBe('done_late');
    expect(milestoneStatus('2026-10-31', null, '2026-10-31')).toBe('pending');
    expect(milestoneStatus('2026-10-31', null, '2026-11-01')).toBe('overdue');
  });
});

describe('plan sign notice (PLAN-4)', () => {
  it('tells the guardians, and the student for their own PFI or PFP', () => {
    expect(planSigners('pei')).toEqual(['guardian']);
    expect(planSigners('pdp')).toEqual(['guardian']);
    expect(planSigners('pfi')).toEqual(['guardian', 'student']);
    expect(planSigners('pfp')).toEqual(['guardian', 'student']);
    expect(planSignNotified('pdp')).toEqual(['guardian']);
    expect(DEFAULT_PLAN_SIGN_NOTICE_POLICY.kinds).toEqual(['pei', 'pdp', 'pfi', 'pfp']);
  });

  it('tells nobody for a kind the school left out', () => {
    expect(planSignNotified('pei', { kinds: ['pdp', 'pfi'] })).toEqual([]);
    expect(planSignNotified('pfi', { kinds: ['pfi'] })).toEqual(['guardian', 'student']);
    expect(planSignNotified('pdp', { kinds: [] })).toEqual([]);
  });

  it('keeps only the known kinds, once, in the register order', () => {
    expect(knownPlanKinds(['pfi', 'xyz', 'pei', 'pfi'])).toEqual(['pei', 'pfi']);
  });
});

describe('planAccess of a student of age (PLAN-5)', () => {
  it('lets the student of age read every plan of theirs', () => {
    expect(planAccess('self', 'pei', true)).toBe('read');
    expect(planAccess('self', 'pdp', true)).toBe('read');
    expect(planAccess('self', 'pei', false)).toBe('none');
  });
});

describe('planSignerRole', () => {
  it('lets the guardians of a minor sign, never the minor for a PEI or a PDP', () => {
    expect(planSignerRole('guardian', 'pei', false)).toBe('guardian');
    expect(planSignerRole('self', 'pei', false)).toBeNull();
    expect(planSignerRole('self', 'pfi', false)).toBe('self');
  });

  it('lets the student of age sign every plan of theirs', () => {
    expect(planSignerRole('self', 'pei', true)).toBe('self');
    expect(planSignerRole('self', 'pdp', true, { adultSigners: 'student' })).toBe('self');
  });

  it('follows the school on the guardians of a student of age', () => {
    expect(planSignerRole('guardian', 'pei', true)).toBe('guardian');
    expect(planSignerRole('guardian', 'pei', true, { adultSigners: 'student' })).toBeNull();
    expect(planSignerRole('guardian', 'pei', false, { adultSigners: 'student' })).toBe('guardian');
  });

  it('keeps out who is neither the student nor a guardian', () => {
    expect(planSignerRole('teacher', 'pei', true)).toBeNull();
    expect(planSignerRole('admin', 'pfi', false)).toBeNull();
  });

  it('reads an unknown stored value as the starting one', () => {
    expect(adultPlanSignersOf('student')).toBe('student');
    expect(adultPlanSignersOf('parents')).toBe('student_and_guardians');
  });
});

describe('reminders of the deadlines (PLAN-6)', () => {
  it('recalls an open deadline within the days the school chose', () => {
    expect(reminderDue('2026-11-30', null, '2026-11-16', 14)).toBe(true);
    expect(reminderDue('2026-11-30', null, '2026-11-15', 14)).toBe(false);
    expect(reminderDue('2026-11-30', null, '2026-11-30', 14)).toBe(true);
    expect(reminderDue('2026-11-30', null, '2026-11-30', 0)).toBe(true);
    expect(reminderDue('2026-11-30', null, '2026-11-29', 0)).toBe(false);
  });

  it('never for a deadline met, passed, or when the school wants none', () => {
    expect(reminderDue('2026-11-30', '2026-11-10', '2026-11-20', 14)).toBe(false);
    expect(reminderDue('2026-11-30', null, '2026-12-01', 14)).toBe(false);
    expect(reminderDue('2026-11-30', null, '2026-11-20', null)).toBe(false);
  });

  it('sends each kind of plan only to whom it concerns, as the school chose', () => {
    expect(reminderRecipientsFor('pdp', DEFAULT_PLAN_REMINDER_TO)).toEqual([
      'inclusion_referent',
      'coordinator',
    ]);
    expect(reminderRecipientsFor('pfi', DEFAULT_PLAN_REMINDER_TO)).toEqual(['coordinator']);
    expect(reminderRecipientsFor('pfi', PLAN_REMINDER_RECIPIENTS)).toEqual([
      'coordinator',
      'pfi_tutor',
      'principal',
    ]);
    expect(reminderRecipientsFor('pei', ['principal', 'pfi_tutor'])).toEqual(['principal']);
    expect(DEFAULT_PLAN_REMINDER_DAYS).toBe(14);
  });
});
