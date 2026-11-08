import { describe, expect, it } from 'vitest';
import {
  checkHomeworkDue,
  checkSubstitution,
  checkTopicCorrection,
  signatureRoleFor,
  substituteMayRecord,
  topicCorrectableUntil,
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

describe('checkTopicCorrection', () => {
  const base = {
    signedByCorrector: true,
    lessonDate: '2026-11-06',
    today: '2026-11-06',
    windowDays: 0,
    previousTopic: 'Il Partenone',
    topic: 'Il Partenone e l’Eretteo',
  };

  it('lets who signed correct the topic on the day of the lesson', () => {
    expect(checkTopicCorrection(base)).toEqual({ ok: true });
  });

  it('refuses who did not sign, before looking at the day', () => {
    expect(
      checkTopicCorrection({ ...base, signedByCorrector: false, today: '2026-12-01' }),
    ).toEqual({ ok: false, reason: 'not_your_lesson' });
  });

  it.each([
    [0, '2026-11-07', false],
    [2, '2026-11-08', true],
    [2, '2026-11-09', false],
  ])('window of %i days, corrected on %s: %s', (windowDays, today, ok) => {
    expect(checkTopicCorrection({ ...base, windowDays, today }).ok).toBe(ok);
  });

  it('refuses a correction that changes nothing', () => {
    expect(checkTopicCorrection({ ...base, topic: ' Il Partenone ' })).toEqual({
      ok: false,
      reason: 'topic_unchanged',
    });
  });

  it('reads a negative or fractional window as whole days from zero', () => {
    expect(topicCorrectableUntil('2026-11-06', -3)).toBe('2026-11-06');
    expect(topicCorrectableUntil('2026-11-30', 1.7)).toBe('2026-12-01');
  });
});
