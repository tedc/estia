import { describe, expect, it } from 'vitest';
import {
  checkHomeworkDue,
  checkSubstitution,
  signatureRoleFor,
  substituteMayRecord,
} from './lessons';

describe('signatureRoleFor', () => {
  it('prefers the post of the lesson subject', () => {
    expect(
      signatureRoleFor(
        [
          { kind: 'support', subjectId: 'sbj_other' },
          { kind: 'lab_codocent', subjectId: 'sbj_lab' },
        ],
        'sbj_lab',
      ),
    ).toBe('lab_codocent');
  });

  it('falls back to any post in the class (support teacher in co-teaching)', () => {
    expect(signatureRoleFor([{ kind: 'support', subjectId: 'sbj_x' }], 'sbj_art')).toBe('support');
  });

  it('is null without a post: only a substitution allows signing', () => {
    expect(signatureRoleFor([], 'sbj_art')).toBeNull();
  });
});

describe('checkSubstitution', () => {
  it('accepts a free colleague', () => {
    expect(
      checkSubstitution({ absentTeacherId: 'usr_a', substituteId: 'usr_b', substituteBusy: false }),
    ).toEqual({ ok: true });
  });

  it('refuses the absent teacher and a busy colleague', () => {
    expect(
      checkSubstitution({ absentTeacherId: 'usr_a', substituteId: 'usr_a', substituteBusy: false }),
    ).toEqual({ ok: false, reason: 'substitute_is_absent_teacher' });
    expect(
      checkSubstitution({ absentTeacherId: 'usr_a', substituteId: 'usr_b', substituteBusy: true }),
    ).toEqual({ ok: false, reason: 'substitute_busy' });
  });
});

describe('checkHomeworkDue', () => {
  it.each([
    ['2026-10-20', '2026-10-20', true],
    ['2026-10-20', '2026-10-27', true],
    ['2026-10-20', '2026-10-19', false],
  ])('assigned %s, due %s: %s', (assignedOn, dueOn, ok) => {
    expect(checkHomeworkDue(assignedOn, dueOn).ok).toBe(ok);
  });
});

describe('substituteMayRecord', () => {
  it('allows the absent teacher’s subject or one of the substitute’s own', () => {
    expect(substituteMayRecord('sbj_art', ['sbj_maths'], 'sbj_art')).toBe(true);
    expect(substituteMayRecord('sbj_art', ['sbj_maths'], 'sbj_maths')).toBe(true);
    expect(substituteMayRecord('sbj_art', ['sbj_maths'], 'sbj_latin')).toBe(false);
  });
});
