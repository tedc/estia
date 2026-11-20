import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HOURS_REQUIREMENTS,
  hoursToMinutes,
  mandatoryHoursProgress,
  pctoRequiredMinutes,
  pctoTotalMinutes,
  type TaggedLesson,
} from './mandatory-hours';

const lesson = (tags: TaggedLesson['tags'], signers: string[], durationMinutes = 60) => ({
  tags,
  signers,
  durationMinutes,
});

describe('mandatoryHoursProgress', () => {
  it('counts tagged lessons once, crediting every signer', () => {
    const [civic, orientation] = mandatoryHoursProgress(
      [
        lesson(['civic_education'], ['usr_a']),
        lesson(['civic_education', 'orientation'], ['usr_b', 'usr_c'], 55),
        lesson([], ['usr_a']),
      ],
      4,
    );
    expect(civic).toEqual({
      tag: 'civic_education',
      requiredMinutes: 33 * 60,
      doneMinutes: 115,
      remainingMinutes: 33 * 60 - 115,
      curricularOnly: true,
      extracurricularMinutes: 0,
      byTeacher: [
        { teacherId: 'usr_a', minutes: 60 },
        { teacherId: 'usr_b', minutes: 55 },
        { teacherId: 'usr_c', minutes: 55 },
      ],
    });
    expect(orientation).toMatchObject({ doneMinutes: 55, requiredMinutes: 30 * 60 });
  });

  it('says when only curricular hours count, and stops at zero remaining', () => {
    const many = Array.from({ length: 31 }, () => lesson(['orientation'], ['usr_a']));
    const first = mandatoryHoursProgress(many, 1).find((p) => p.tag === 'orientation');
    expect(first).toMatchObject({ curricularOnly: false, remainingMinutes: 0 });
    const third = mandatoryHoursProgress(many, 3).find((p) => p.tag === 'orientation');
    expect(third?.curricularOnly).toBe(true);
  });

  it('asks nothing of a section of the infanzia, which has no year of course', () => {
    const progress = mandatoryHoursProgress([lesson(['orientation'], ['usr_a'])], null);
    expect(progress.every((p) => p.requiredMinutes === null && !p.curricularOnly)).toBe(true);
  });

  it('takes the requirements as a parameter', () => {
    const [only] = mandatoryHoursProgress([], 2, [
      { tag: 'orientation', minutesByLevel: { 5: 600 }, curricularLevels: [] },
    ]);
    expect(only).toMatchObject({ requiredMinutes: null, remainingMinutes: null });
  });
});

describe('PCTO hours', () => {
  it.each([
    [4, 240],
    [2.5, 150],
    [0.25, 15],
    [0, null],
    [-1, null],
    [Number.NaN, null],
  ])('%s hours are %s minutes', (hours, minutes) => {
    expect(hoursToMinutes(hours)).toBe(minutes);
  });

  it('sums the activities', () => {
    expect(pctoTotalMinutes([{ minutes: 240 }, { minutes: 150 }])).toBe(390);
  });
});

describe('pctoRequiredMinutes', () => {
  it('follows the kind of school, and is unknown without one', () => {
    expect(pctoRequiredMinutes('liceo')).toBe(90 * 60);
    expect(pctoRequiredMinutes('tecnico')).toBe(150 * 60);
    expect(pctoRequiredMinutes('professionale')).toBe(210 * 60);
    expect(pctoRequiredMinutes(null)).toBeNull();
    expect(pctoRequiredMinutes('liceo', { liceo: 100, tecnico: 150, professionale: 210 })).toBe(
      6000,
    );
  });
});

describe('extracurricular orientation', () => {
  it('counts in years I and II, never where only curricular hours count', () => {
    const outside = [{ tag: 'orientation' as const, minutes: 120 }];
    const first = mandatoryHoursProgress([], 1, DEFAULT_HOURS_REQUIREMENTS, outside);
    expect(first.find((p) => p.tag === 'orientation')).toMatchObject({
      doneMinutes: 120,
      extracurricularMinutes: 120,
    });
    const fourth = mandatoryHoursProgress([], 4, DEFAULT_HOURS_REQUIREMENTS, outside);
    expect(fourth.find((p) => p.tag === 'orientation')?.doneMinutes).toBe(0);
  });
});
