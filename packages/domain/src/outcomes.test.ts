import { describe, expect, it } from 'vitest';
import {
  checkDeferredOutcome,
  checkMinutesTemplate,
  checkOutcome,
  DEFAULT_MINUTES_LABELS,
  DEFAULT_MINUTES_TEMPLATE,
  type MinutesFacts,
  needsCitizenshipEssay,
  type OutcomeInput,
  proposeOutcome,
  scrutinyMinutesDraft,
} from './outcomes';

const base: OutcomeInput = {
  level: 3,
  grades: [
    { subjectId: 'ita', grade: 7 },
    { subjectId: 'mat', grade: 5 },
    { subjectId: 'ing', grade: 6 },
  ],
  behaviourGrade: 8,
  yearValid: true,
};
const allPass = { ...base, grades: base.grades.map((g) => ({ ...g, grade: 7 })) };

describe('proposeOutcome', () => {
  it('admits, suspends with the debts, or does not admit', () => {
    expect(proposeOutcome(allPass).outcome).toBe('admitted');
    expect(proposeOutcome(base)).toEqual({
      outcome: 'suspended_judgement',
      insufficientSubjectIds: ['mat'],
    });
    const many = {
      ...base,
      grades: ['a', 'b', 'c', 'd'].map((subjectId) => ({ subjectId, grade: 4 })),
    };
    expect(proposeOutcome(many).outcome).toBe('not_admitted');
    expect(
      proposeOutcome(many, { maxDebtSubjects: 4, passMark: 6, suspendedBehaviourGrade: 6 }).outcome,
    ).toBe('suspended_judgement');
  });

  it('follows the behaviour grade and the validity of the year', () => {
    expect(proposeOutcome({ ...allPass, behaviourGrade: 6 }).outcome).toBe('suspended_judgement');
    expect(proposeOutcome({ ...allPass, behaviourGrade: 5 }).outcome).toBe('not_admitted');
    expect(proposeOutcome({ ...allPass, yearValid: false }).outcome).toBe('year_not_valid');
  });

  it('never suspends in the fifth year', () => {
    expect(proposeOutcome({ ...base, level: 5 }).outcome).toBe('not_admitted');
    expect(proposeOutcome({ ...allPass, level: 5, behaviourGrade: 6 }).outcome).toBe('admitted');
  });
});

describe('checkOutcome', () => {
  const decide = (outcome: string, extra: Record<string, unknown> = {}) => ({
    outcome: outcome as 'admitted',
    motivation: null,
    debtSubjectIds: [],
    ...extra,
  });

  it('accepts the decisions the grades allow', () => {
    expect(checkOutcome(allPass, decide('admitted'))).toEqual({ ok: true });
    expect(checkOutcome(base, decide('suspended_judgement', { debtSubjectIds: ['mat'] }))).toEqual({
      ok: true,
    });
    expect(checkOutcome(base, decide('not_admitted', { motivation: 'Lacune gravi' }))).toEqual({
      ok: true,
    });
    expect(checkOutcome({ ...allPass, behaviourGrade: 6 }, decide('suspended_judgement'))).toEqual({
      ok: true,
    });
    expect(
      checkOutcome({ ...base, level: 5 }, decide('admitted', { motivation: 'Percorso positivo' })),
    ).toEqual({ ok: true });
  });

  it('refuses decisions that contradict the grades', () => {
    const reason = (input: OutcomeInput, d: ReturnType<typeof decide>) => {
      const r = checkOutcome(input, d);
      return r.ok ? 'ok' : r.reason;
    };
    expect(reason(base, decide('admitted'))).toBe('insufficient_grades');
    expect(reason(base, decide('not_admitted'))).toBe('motivation_required');
    expect(reason(base, decide('suspended_judgement'))).toBe('debts_required');
    expect(reason(base, decide('suspended_judgement', { debtSubjectIds: ['ita'] }))).toBe(
      'debt_not_insufficient',
    );
    expect(reason(base, decide('admitted', { debtSubjectIds: ['mat'] }))).toBe('debts_not_allowed');
    expect(
      reason({ ...base, level: 5 }, decide('suspended_judgement', { debtSubjectIds: ['mat'] })),
    ).toBe('no_suspension_in_final_year');
    expect(reason({ ...base, level: 5 }, decide('admitted'))).toBe('motivation_required');
    expect(reason({ ...allPass, behaviourGrade: 6 }, decide('admitted'))).toBe(
      'behaviour_insufficient',
    );
    expect(reason({ ...allPass, behaviourGrade: 5 }, decide('suspended_judgement'))).toBe(
      'behaviour_insufficient',
    );
    expect(reason({ ...allPass, yearValid: false }, decide('admitted'))).toBe(
      'year_not_valid_required',
    );
    expect(reason(allPass, decide('year_not_valid'))).toBe('year_valid');
  });
});

describe('checkDeferredOutcome', () => {
  it('wants every recovery result, all sufficient to admit, a motivation to refuse', () => {
    expect(
      checkDeferredOutcome({ recoveryGrades: [6, null], outcome: 'admitted', motivation: null }),
    ).toEqual({ ok: false, reason: 'recovery_missing' });
    expect(
      checkDeferredOutcome({ recoveryGrades: [6, 5], outcome: 'admitted', motivation: null }),
    ).toEqual({ ok: false, reason: 'insufficient_grades' });
    expect(
      checkDeferredOutcome({ recoveryGrades: [5], outcome: 'not_admitted', motivation: ' ' }),
    ).toEqual({ ok: false, reason: 'motivation_required' });
    expect(
      checkDeferredOutcome({ recoveryGrades: [6, 7], outcome: 'admitted', motivation: null }),
    ).toEqual({ ok: true });
  });
});

describe('scrutinyMinutesDraft', () => {
  const facts: MinutesFacts = {
    className: '3ª A',
    schoolYear: '2026/27',
    periodName: 'finale',
    date: '2027-06-12',
    students: [
      { name: 'Rossi Anna', outcome: 'admitted', debts: [] },
      { name: 'Bianchi Luca', outcome: 'suspended_judgement', debts: ['Matematica'] },
      { name: 'Verdi {date}', outcome: null, debts: [] },
    ],
  };

  it('lists the outcomes and the debts in the suggested template and words', () => {
    const text = scrutinyMinutesDraft(facts, DEFAULT_MINUTES_TEMPLATE, DEFAULT_MINUTES_LABELS);
    expect(text).toBe(
      [
        'Scrutinio finale, classe 3ª A, anno scolastico 2026/27.',
        'Data: 2027-06-12.',
        '',
        'Esiti:',
        '- Rossi Anna: ammesso/a',
        '- Bianchi Luca: giudizio sospeso (carenze: Matematica)',
        // A placeholder inside a name is not filled: one pass over the template only.
        '- Verdi {date}: da deliberare',
      ].join('\n'),
    );
  });

  it('follows the template and the words the school chose', () => {
    const text = scrutinyMinutesDraft(
      facts,
      'Verbale della classe {className} ({schoolYear})\n{students}\nFirmato {unknown}',
      {
        ...DEFAULT_MINUTES_LABELS,
        admitted: 'AMMESSO/A alla classe successiva',
        undecided: 'in attesa',
        debts: 'debiti formativi',
      },
    );
    expect(text).toBe(
      [
        'Verbale della classe 3ª A (2026/27)',
        '- Rossi Anna: AMMESSO/A alla classe successiva',
        '- Bianchi Luca: giudizio sospeso (debiti formativi: Matematica)',
        '- Verdi {date}: in attesa',
        'Firmato {unknown}',
      ].join('\n'),
    );
  });

  it('checks a template: known placeholders and the list of outcomes', () => {
    expect(checkMinutesTemplate(DEFAULT_MINUTES_TEMPLATE)).toEqual({ ok: true });
    expect(checkMinutesTemplate('Classe {classe}\n{students}')).toEqual({
      ok: false,
      reason: 'unknown_placeholder',
      placeholder: 'classe',
    });
    expect(checkMinutesTemplate('Classe {className}')).toEqual({
      ok: false,
      reason: 'students_required',
    });
  });
});

describe('the elaborato di cittadinanza (behaviour 6)', () => {
  it('is needed with 6 in behaviour, and admission waits for it and wants it sufficient', () => {
    expect(needsCitizenshipEssay(6)).toBe(true);
    expect(needsCitizenshipEssay(7)).toBe(false);
    const base = { recoveryGrades: [], outcome: 'admitted' as const, motivation: null };
    expect(checkDeferredOutcome({ ...base, essayGrade: null })).toEqual({
      ok: false,
      reason: 'essay_missing',
    });
    expect(checkDeferredOutcome({ ...base, essayGrade: 5 })).toEqual({
      ok: false,
      reason: 'essay_insufficient',
    });
    expect(checkDeferredOutcome({ ...base, essayGrade: 7 })).toEqual({ ok: true });
    expect(
      checkDeferredOutcome({
        ...base,
        outcome: 'not_admitted',
        motivation: 'Elaborato non svolto',
        essayGrade: 4,
      }),
    ).toEqual({ ok: true });
  });
});
