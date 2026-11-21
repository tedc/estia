import { describe, expect, it } from 'vitest';
import {
  appliesToLevel,
  checkSchoolLevelOverrides,
  isFinalYear,
  LEGAL_SCHOOL_LEVEL_RULES,
  PRIMARY_JUDGEMENTS,
  SCHOOL_LEVEL_CHANGEABLE,
  type SchoolWideRules,
  schoolLevelRuleSources,
  schoolLevelRules,
} from './school-level-rules';
import { SCHOOL_LEVEL_YEARS } from './school-levels';
import { SCHOOL_LEVELS } from './vocabulary';

// The school-wide values of a school that never changed them (the defaults of `schools`).
const TODAY: SchoolWideRules = {
  passMark: 6,
  maxDebtSubjects: 3,
  civicEducationHours: 33,
  orientationHours: 30,
  studentsPerCompanion: 15,
};

describe('the legal rules of each school level', () => {
  it('has rules for every level, with the years of the classes', () => {
    expect(Object.keys(LEGAL_SCHOOL_LEVEL_RULES).sort()).toEqual([...SCHOOL_LEVELS].sort());
    for (const level of SCHOOL_LEVELS) {
      const rules = LEGAL_SCHOOL_LEVEL_RULES[level];
      expect(rules.schoolLevel).toBe(level);
      expect(rules.years).toEqual(SCHOOL_LEVEL_YEARS[level]);
      expect(rules.finalYear).toBe(SCHOOL_LEVEL_YEARS[level]?.max ?? null);
    }
  });

  it('gives the infanzia no evaluation, no outcome and no hours', () => {
    expect(LEGAL_SCHOOL_LEVEL_RULES.infanzia).toMatchObject({
      years: null,
      finalYear: null,
      evaluation: 'none',
      judgementScale: [],
      passMark: null,
      behaviour: 'none',
      finalOutcome: 'none',
      creditYears: [],
      suspendedJudgement: false,
      attendanceShare: null,
      civicEducationHours: null,
      orientationHours: null,
      competenceCertificationYears: [],
    });
  });

  it('gives the primaria judgements, no attendance quota and the certification in 5ª', () => {
    expect(LEGAL_SCHOOL_LEVEL_RULES.primaria).toMatchObject({
      finalYear: 5,
      evaluation: 'judgements',
      judgementScale: [...PRIMARY_JUDGEMENTS],
      passMark: null,
      behaviour: 'judgement',
      finalOutcome: 'next_level',
      creditYears: [],
      suspendedJudgement: false,
      maxDebtSubjects: null,
      attendanceShare: null,
      civicEducationHours: 33,
      orientationHours: null,
      competenceCertificationYears: [5],
    });
  });

  it('gives the media tenths, the first-cycle exam and three quarters of attendance', () => {
    expect(LEGAL_SCHOOL_LEVEL_RULES.secondaria_primo_grado).toMatchObject({
      finalYear: 3,
      evaluation: 'tenths',
      passMark: 6,
      behaviour: 'tenths',
      finalOutcome: 'first_cycle_exam',
      creditYears: [],
      suspendedJudgement: false,
      attendanceShare: 0.75,
      civicEducationHours: 33,
      orientationHours: 30,
      competenceCertificationYears: [3],
    });
  });

  it('gives the superiori the credit, the suspension and the esame di Stato', () => {
    expect(LEGAL_SCHOOL_LEVEL_RULES.secondaria_secondo_grado).toMatchObject({
      finalYear: 5,
      evaluation: 'tenths',
      passMark: 6,
      behaviour: 'tenths',
      finalOutcome: 'state_exam',
      creditYears: [3, 4, 5],
      suspendedJudgement: true,
      maxDebtSubjects: 3,
      attendanceShare: 0.75,
      civicEducationHours: 33,
      orientationHours: 30,
      orientationCurricularYears: [3, 4, 5],
      competenceCertificationYears: [2],
      studentsPerCompanion: 15,
    });
  });

  it('gives the adults no behaviour mark and no suspension', () => {
    for (const level of [
      'cpia_alfabetizzazione',
      'cpia_primo_livello',
      'adulti_secondo_livello',
    ] as const) {
      expect(LEGAL_SCHOOL_LEVEL_RULES[level]).toMatchObject({
        behaviour: 'none',
        suspendedJudgement: false,
      });
    }
    expect(LEGAL_SCHOOL_LEVEL_RULES.cpia_alfabetizzazione.finalOutcome).toBe('level_certificate');
    expect(LEGAL_SCHOOL_LEVEL_RULES.adulti_secondo_livello.finalOutcome).toBe('state_exam');
  });

  it('keeps every value coherent with its form', () => {
    for (const level of SCHOOL_LEVELS) {
      const r = LEGAL_SCHOOL_LEVEL_RULES[level];
      expect(r.judgementScale.length > 0).toBe(r.evaluation === 'judgements');
      expect(r.behaviourScale.length > 0).toBe(r.behaviour === 'judgement');
      expect(r.passMark !== null).toBe(r.evaluation === 'tenths');
      expect(r.maxDebtSubjects !== null).toBe(r.suspendedJudgement);
      for (const y of [...r.creditYears, ...r.competenceCertificationYears])
        expect(r.years && y >= r.years.min && y <= r.years.max).toBe(true);
    }
  });

  it('cites a norm for every value, and marks what waits for ORD-30', () => {
    for (const level of SCHOOL_LEVELS) {
      const sources = schoolLevelRuleSources(level);
      for (const field of Object.keys(LEGAL_SCHOOL_LEVEL_RULES[level])) {
        if (field === 'schoolLevel') continue;
        expect(sources[field as keyof typeof sources].norm.length).toBeGreaterThan(5);
      }
    }
    expect(schoolLevelRuleSources('secondaria_secondo_grado').attendanceShare).toEqual({
      norm: 'DPR 122/2009, art. 14, c. 7 (tre quarti del monte ore)',
      toVerify: false,
    });
    expect(schoolLevelRuleSources('cpia_primo_livello').attendanceShare.toVerify).toBe(true);
    // The most debt subjects is the collegio's choice, not a number of the law.
    const upper = schoolLevelRuleSources('secondaria_secondo_grado');
    expect(upper.suspendedJudgement.toVerify).toBe(false);
    expect(upper.maxDebtSubjects).toMatchObject({ toVerify: true });
    expect(upper.maxDebtSubjects.norm).toMatch(/collegio/);
  });
});

describe('the rules of a level in a school', () => {
  it('keeps today’s values for a school of the superiori that changed nothing', () => {
    expect(schoolLevelRules('secondaria_secondo_grado', TODAY)).toEqual(
      LEGAL_SCHOOL_LEVEL_RULES.secondaria_secondo_grado,
    );
  });

  it('applies the school-wide values only where the level has them', () => {
    const school = { ...TODAY, passMark: 5.5, maxDebtSubjects: 2, civicEducationHours: 40 };
    expect(schoolLevelRules('secondaria_secondo_grado', school)).toMatchObject({
      passMark: 5.5,
      maxDebtSubjects: 2,
      civicEducationHours: 40,
    });
    // No pass mark in the primaria, no debts in the media, no hours in the infanzia.
    expect(schoolLevelRules('primaria', school).passMark).toBeNull();
    expect(schoolLevelRules('secondaria_primo_grado', school).maxDebtSubjects).toBeNull();
    expect(schoolLevelRules('infanzia', school).civicEducationHours).toBeNull();
  });

  it('lets the level change what the school decided, and goes back to it with null', () => {
    const rules = schoolLevelRules('primaria', TODAY, {
      judgementScale: ['Avanzato', 'Intermedio', 'Base', 'In via di prima acquisizione'],
      studentsPerCompanion: 10,
      passMark: 7,
    });
    expect(rules.judgementScale).toEqual([
      'Avanzato',
      'Intermedio',
      'Base',
      'In via di prima acquisizione',
    ]);
    expect(rules.studentsPerCompanion).toBe(10);
    expect(rules.passMark).toBeNull();
    expect(schoolLevelRules('primaria', TODAY, { studentsPerCompanion: null })).toEqual(
      LEGAL_SCHOOL_LEVEL_RULES.primaria,
    );
  });

  it('never changes what the law fixes', () => {
    const rules = schoolLevelRules('secondaria_primo_grado', TODAY, { orientationHours: 40 });
    expect(rules).toMatchObject({
      evaluation: 'tenths',
      finalOutcome: 'first_cycle_exam',
      attendanceShare: 0.75,
      orientationHours: 40,
    });
  });

  it('answers whether a year closes the level', () => {
    expect(isFinalYear(LEGAL_SCHOOL_LEVEL_RULES.secondaria_secondo_grado, 5)).toBe(true);
    expect(isFinalYear(LEGAL_SCHOOL_LEVEL_RULES.secondaria_primo_grado, 3)).toBe(true);
    expect(isFinalYear(LEGAL_SCHOOL_LEVEL_RULES.secondaria_primo_grado, 5)).toBe(false);
    expect(isFinalYear(LEGAL_SCHOOL_LEVEL_RULES.infanzia, null)).toBe(false);
  });
});

describe('what a school may change for a level', () => {
  it('accepts the values of the level and trims the scales', () => {
    expect(
      checkSchoolLevelOverrides('primaria', {
        judgementScale: [' Ottimo ', 'Buono', ''],
        civicEducationHours: 40,
      }),
    ).toEqual({
      ok: true,
      overrides: { judgementScale: ['Ottimo', 'Buono'], civicEducationHours: 40 },
    });
    expect(checkSchoolLevelOverrides('infanzia', { studentsPerCompanion: 5 }).ok).toBe(true);
  });

  it('refuses a value the level does not have', () => {
    expect(checkSchoolLevelOverrides('primaria', { passMark: 6 })).toEqual({
      ok: false,
      reason: 'not_for_this_level',
      field: 'passMark',
    });
    expect(checkSchoolLevelOverrides('secondaria_primo_grado', { maxDebtSubjects: 2 })).toEqual({
      ok: false,
      reason: 'not_for_this_level',
      field: 'maxDebtSubjects',
    });
    expect(checkSchoolLevelOverrides('infanzia', { civicEducationHours: 10 }).ok).toBe(false);
  });

  it('refuses hours under the law and scales of fewer than two judgements', () => {
    expect(checkSchoolLevelOverrides('primaria', { civicEducationHours: 20 })).toEqual({
      ok: false,
      reason: 'below_legal_minimum',
      field: 'civicEducationHours',
    });
    expect(checkSchoolLevelOverrides('primaria', { behaviourScale: ['Buono', 'buono'] })).toEqual({
      ok: false,
      reason: 'invalid_scale',
      field: 'behaviourScale',
    });
  });

  it('knows which values each level has', () => {
    const changeable = (level: (typeof SCHOOL_LEVELS)[number]) =>
      SCHOOL_LEVEL_CHANGEABLE.filter((f) => appliesToLevel(LEGAL_SCHOOL_LEVEL_RULES[level], f));
    expect(changeable('infanzia')).toEqual(['studentsPerCompanion']);
    expect(changeable('secondaria_secondo_grado')).toEqual([
      'passMark',
      'maxDebtSubjects',
      'civicEducationHours',
      'orientationHours',
      'studentsPerCompanion',
      'dailyEvaluation',
      'dailyJudgementScale',
      'familyDailyJudgements',
    ]);
  });
});
