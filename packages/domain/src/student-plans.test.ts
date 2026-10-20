import { describe, expect, it } from 'vitest';
import {
  checkPlanMeasures,
  checkPlanSections,
  measuresInForce,
  nextPlanVersion,
  PLAN_SECTIONS,
  type PlanVersionRef,
  planAccess,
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
    expect(planAccess('none')).toBe('none');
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
    ): PlanVersionRef => ({ id, kind, version: v, yearStartsOn, measures });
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
});
