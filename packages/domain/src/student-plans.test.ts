import { describe, expect, it } from 'vitest';
import { checkPlanSections, nextPlanVersion, PLAN_SECTIONS, planAccess } from './student-plans';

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
