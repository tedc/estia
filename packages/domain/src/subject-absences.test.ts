import { describe, expect, it } from 'vitest';
import {
  checkSubjectAbsenceOptions,
  DEFAULT_SUBJECT_ABSENCE_OPTIONS,
  type SubjectLessonInput,
  type SubjectStudentDay,
  type SubjectStudentInput,
  subjectAbsences,
} from './subject-absences';

// Bell times of a school starting at 8:00, hours of 60 minutes.
const at = (h: number, m = 0) => h * 60 + m;
const lesson = (id: string, date: string, slot: number, extra: Partial<SubjectLessonInput> = {}) =>
  ({
    id,
    date,
    slot,
    durationMinutes: 60,
    studyGroupId: null,
    start: at(7 + slot),
    ...extra,
  }) satisfies SubjectLessonInput;

// Maths on Monday 2nd hour and Wednesday 4th hour, two weeks.
const LESSONS = [
  lesson('les_1', '2026-11-02', 2),
  lesson('les_2', '2026-11-04', 4),
  lesson('les_3', '2026-11-09', 2),
  lesson('les_4', '2026-11-11', 4),
];

const student = (days: Record<string, SubjectStudentDay> = {}): SubjectStudentInput => ({
  enrolments: [{ startsOn: '2026-09-14', endsOn: null }],
  groups: [],
  days: new Map(Object.entries(days)),
});
const day = (
  events: SubjectStudentDay['events'],
  outOfClass: SubjectStudentDay['outOfClass'] = [],
) => ({ events, outOfClass });

describe('subjectAbsences', () => {
  it('counts nothing for a student always present', () => {
    expect(subjectAbsences(LESSONS, student())).toEqual({
      heldLessons: 4,
      heldMinutes: 240,
      missedLessons: 0,
      missedMinutes: 0,
      share: 0,
      missed: [],
    });
  });

  it('counts the whole lesson on a day of absence', () => {
    const r = subjectAbsences(
      LESSONS,
      student({
        '2026-11-04': day([{ id: 'att_1', kind: 'absence', slot: null, clock: null }]),
      }),
    );
    expect(r.missedLessons).toBe(1);
    expect(r.missedMinutes).toBe(60);
    expect(r.share).toBe(0.25);
    expect(r.missed[0]).toMatchObject({
      lessonId: 'les_2',
      reason: 'absence',
      eventId: 'att_1',
      missedMinutes: 60,
    });
  });

  it('counts an hourly absence only in its hour', () => {
    const r = subjectAbsences(
      LESSONS,
      student({
        '2026-11-02': day([{ id: 'att_1', kind: 'hourly_absence', slot: 3, clock: null }]),
        '2026-11-09': day([{ id: 'att_2', kind: 'hourly_absence', slot: 2, clock: null }]),
      }),
    );
    expect(r.missed.map((m) => m.lessonId)).toEqual(['les_3']);
  });

  it('counts a late entry after the end of the hour as the whole lesson', () => {
    const r = subjectAbsences(
      LESSONS,
      student({
        '2026-11-02': day([{ id: 'att_1', kind: 'late_entry', slot: 3, clock: at(10, 5) }]),
      }),
    );
    expect(r.missed).toEqual([expect.objectContaining({ lessonId: 'les_1', missedMinutes: 60 })]);
  });

  it('counts the minutes of a late entry in the middle of the hour', () => {
    const r = subjectAbsences(
      LESSONS,
      student({
        '2026-11-02': day([{ id: 'att_1', kind: 'late_entry', slot: 2, clock: at(9, 20) }]),
      }),
    );
    expect(r.missed).toEqual([
      expect.objectContaining({ lessonId: 'les_1', missedMinutes: 20, actualMinutes: 20 }),
    ]);
  });

  it('counts nothing for a late entry before the lesson', () => {
    const r = subjectAbsences(
      LESSONS,
      student({
        '2026-11-04': day([{ id: 'att_1', kind: 'late_entry', slot: 2, clock: at(9, 10) }]),
      }),
    );
    expect(r.missed).toEqual([]);
  });

  it('counts an early exit before the start of the hour and in the middle of it', () => {
    const r = subjectAbsences(
      LESSONS,
      student({
        '2026-11-04': day([{ id: 'att_1', kind: 'early_exit', slot: 3, clock: at(10, 0) }]),
        '2026-11-11': day([{ id: 'att_2', kind: 'early_exit', slot: 4, clock: at(11, 45) }]),
      }),
    );
    expect(r.missed.map((m) => [m.lessonId, m.missedMinutes, m.reason])).toEqual([
      ['les_2', 60, 'early_exit'],
      ['les_4', 15, 'early_exit'],
    ]);
  });

  it('goes by hour when the clock time is not known', () => {
    const noBells = LESSONS.map((l) => ({ ...l, start: null }));
    const r = subjectAbsences(
      noBells,
      student({
        '2026-11-02': day([{ id: 'att_1', kind: 'late_entry', slot: 3, clock: at(10, 5) }]),
        '2026-11-04': day([{ id: 'att_2', kind: 'early_exit', slot: 4, clock: null }]),
        '2026-11-09': day([{ id: 'att_3', kind: 'late_entry', slot: 2, clock: null }]),
      }),
    );
    expect(r.missed.map((m) => m.lessonId)).toEqual(['les_1', 'les_2']);
  });

  it('does not count a cancelled lesson', () => {
    const lessons = [...LESSONS.slice(1), { ...LESSONS[0], cancelled: true }];
    const r = subjectAbsences(
      lessons as SubjectLessonInput[],
      student({
        '2026-11-02': day([{ id: 'att_1', kind: 'absence', slot: null, clock: null }]),
      }),
    );
    expect(r.heldLessons).toBe(3);
    expect(r.missed).toEqual([]);
  });

  it('does not count the hours out of class for an activity of the school', () => {
    const r = subjectAbsences(
      LESSONS,
      student({
        '2026-11-02': day(
          [{ id: 'att_1', kind: 'late_entry', slot: 4, clock: at(11, 0) }],
          [{ fromSlot: 1, toSlot: 3 }],
        ),
      }),
    );
    expect(r.missed).toEqual([]);
  });

  it('does not count a lesson for a group the student is not in', () => {
    const lessons = LESSONS.map((l) => ({ ...l, studyGroupId: 'grp_rel' }));
    const away = subjectAbsences(lessons, student());
    expect(away.heldLessons).toBe(0);
    expect(away.share).toBeNull();
    const member = subjectAbsences(lessons, { ...student(), groups: ['grp_rel'] });
    expect(member.heldLessons).toBe(4);
  });

  it('does not count lessons before the student joined the class', () => {
    const r = subjectAbsences(LESSONS, {
      ...student(),
      enrolments: [{ startsOn: '2026-11-05', endsOn: null }],
    });
    expect(r.heldLessons).toBe(2);
  });

  it('applies the school’s threshold to a lesson missed in part', () => {
    const days = {
      '2026-11-02': day([{ id: 'att_1', kind: 'late_entry', slot: 2, clock: at(9, 20) }]),
      '2026-11-04': day([{ id: 'att_2', kind: 'early_exit', slot: 4, clock: at(11, 50) }]),
    };
    const whole = subjectAbsences(LESSONS, student(days), {
      wholeLessonFromMinutes: 15,
      shortCounts: true,
    });
    expect(whole.missed.map((m) => [m.lessonId, m.missedMinutes, m.actualMinutes])).toEqual([
      ['les_1', 60, 20],
      ['les_2', 10, 10],
    ]);
    const strict = subjectAbsences(LESSONS, student(days), {
      wholeLessonFromMinutes: 15,
      shortCounts: false,
    });
    expect(strict.missed.map((m) => m.lessonId)).toEqual(['les_1']);
    expect(strict.missedMinutes).toBe(60);
  });

  it('checks the threshold', () => {
    expect(checkSubjectAbsenceOptions(DEFAULT_SUBJECT_ABSENCE_OPTIONS)).toBe(true);
    expect(checkSubjectAbsenceOptions({ wholeLessonFromMinutes: 10, shortCounts: false })).toBe(
      true,
    );
    expect(checkSubjectAbsenceOptions({ wholeLessonFromMinutes: 0, shortCounts: true })).toBe(
      false,
    );
    expect(checkSubjectAbsenceOptions({ wholeLessonFromMinutes: 7.5, shortCounts: true })).toBe(
      false,
    );
  });
});
