import { describe, expect, it } from 'vitest';
import {
  annualMinutesFromCalendar,
  checkClosure,
  closureApplies,
  DEFAULT_LESSON_WEEKDAYS,
  dayStatus,
  easterSunday,
  type LessonCalendar,
  lessonDays,
  lessonDaysBetween,
  nationalHolidays,
} from './calendar';

const calendar: LessonCalendar = {
  lessonsStartOn: '2026-09-14',
  lessonsEndOn: '2027-06-09',
  yearStartsOn: '2026-09-01',
  yearEndsOn: '2027-08-31',
  weekdays: DEFAULT_LESSON_WEEKDAYS,
  closures: [
    {
      kind: 'vacation',
      startsOn: '2026-12-23',
      endsOn: '2027-01-06',
      campusId: null,
      classGroupId: null,
      description: 'Vacanze di Natale',
    },
  ],
};

describe('easterSunday', () => {
  it('matches the known dates', () => {
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
    expect(easterSunday(2024)).toBe('2024-03-31');
    expect(easterSunday(2000)).toBe('2000-04-23');
  });
});

describe('nationalHolidays', () => {
  it('lists the fixed holidays, Easter Monday and, from 2026, 4 October', () => {
    const dates = nationalHolidays(2027).map((h) => h.date);
    expect(dates).toEqual([
      '2027-01-01',
      '2027-01-06',
      '2027-03-28',
      '2027-03-29',
      '2027-04-25',
      '2027-05-01',
      '2027-06-02',
      '2027-08-15',
      '2027-10-04',
      '2027-11-01',
      '2027-12-08',
      '2027-12-25',
      '2027-12-26',
    ]);
    expect(nationalHolidays(2025).some((h) => h.date === '2025-10-04')).toBe(false);
  });
});

describe('dayStatus', () => {
  it('says why a day has no lessons', () => {
    expect(dayStatus(calendar, '2026-10-21')).toEqual({ lessonDay: true });
    expect(dayStatus(calendar, '2026-09-10')).toMatchObject({ reason: 'outside_lessons' });
    expect(dayStatus(calendar, '2026-11-01')).toMatchObject({ reason: 'national_holiday' });
    expect(dayStatus(calendar, '2026-10-25')).toMatchObject({ reason: 'not_a_lesson_weekday' });
    expect(dayStatus(calendar, '2026-12-28')).toEqual({
      lessonDay: false,
      reason: 'vacation',
      name: 'Vacanze di Natale',
    });
    expect(dayStatus(calendar, '2027-03-29')).toMatchObject({
      reason: 'national_holiday',
      name: "Lunedì dell'Angelo",
    });
  });

  it('uses the school year when the lesson dates are not set', () => {
    const open = { ...calendar, lessonsStartOn: null, lessonsEndOn: null, closures: [] };
    expect(dayStatus(open, '2026-09-02')).toEqual({ lessonDay: true });
    expect(dayStatus(open, '2027-09-01')).toMatchObject({ reason: 'outside_lessons' });
  });

  it('counts the lesson days of a week with a holiday, and of a short week', () => {
    // Mon 2 – Sun 8 November 2026: no holiday, six days; with Monday–Friday, five.
    expect(lessonDaysBetween(calendar, '2026-11-02', '2026-11-08')).toHaveLength(6);
    const short = { ...calendar, weekdays: [1, 2, 3, 4, 5] };
    expect(lessonDaysBetween(short, '2026-11-02', '2026-11-08')).toHaveLength(5);
    // 7–13 December 2026: Tuesday 8 is a holiday.
    expect(lessonDaysBetween(calendar, '2026-12-07', '2026-12-13')).toHaveLength(5);
  });
});

describe('closureApplies', () => {
  it('applies a school closure to all, a campus one to its classes, a class one to it', () => {
    const target = { classGroupId: 'cls_a', campusId: 'plx_1' };
    expect(closureApplies({ campusId: null, classGroupId: null }, target)).toBe(true);
    expect(closureApplies({ campusId: 'plx_1', classGroupId: null }, target)).toBe(true);
    expect(closureApplies({ campusId: 'plx_2', classGroupId: null }, target)).toBe(false);
    expect(closureApplies({ campusId: null, classGroupId: 'cls_b' }, target)).toBe(false);
  });
});

describe('annualMinutesFromCalendar', () => {
  it('sums the timetable of each lesson day, and is null without data', () => {
    const entries = [
      { weekday: 1, slot: 1, durationMinutes: 60, validFrom: '2026-09-01', validTo: null },
      { weekday: 1, slot: 1, durationMinutes: 60, validFrom: '2026-09-01', validTo: null },
      { weekday: 3, slot: 2, durationMinutes: 50, validFrom: '2026-09-01', validTo: null },
    ];
    const week = { ...calendar, lessonsStartOn: '2026-11-02', lessonsEndOn: '2026-11-08' };
    // Monday 60 (co-teaching once) + Wednesday 50.
    expect(annualMinutesFromCalendar(entries, week)).toBe(110);
    expect(annualMinutesFromCalendar([], week)).toBeNull();
    expect(annualMinutesFromCalendar(entries, { ...week, lessonsStartOn: null })).toBeNull();
    expect(lessonDays(week)).toHaveLength(6);
  });
});

describe('checkClosure', () => {
  const year = { startsOn: '2026-09-01', endsOn: '2027-08-31' };
  const draft = {
    startsOn: '2026-11-02',
    endsOn: '2026-11-03',
    campusId: null,
    classGroupId: null,
  };
  it('wants dates in order, inside the year, one scope', () => {
    expect(checkClosure(draft, year)).toEqual({ ok: true });
    expect(checkClosure({ ...draft, endsOn: '2026-11-01' }, year)).toEqual({
      ok: false,
      reason: 'dates_out_of_order',
    });
    expect(checkClosure({ ...draft, startsOn: '2026-08-31' }, year)).toEqual({
      ok: false,
      reason: 'outside_school_year',
    });
    expect(checkClosure({ ...draft, campusId: 'plx_1', classGroupId: 'cls_a' }, year)).toEqual({
      ok: false,
      reason: 'one_scope_only',
    });
  });
});

describe('extra lesson days', () => {
  it('makes a Saturday of a Monday–Friday school a lesson day, unless it is a holiday', () => {
    const calendar = {
      lessonsStartOn: '2026-09-14',
      lessonsEndOn: '2027-06-08',
      yearStartsOn: '2026-09-01',
      yearEndsOn: '2027-08-31',
      weekdays: [1, 2, 3, 4, 5],
      closures: [],
      extraDays: [
        { date: '2026-10-24', description: 'Recupero del 2 novembre' },
        { date: '2026-12-26', description: 'Santo Stefano' },
      ],
    };
    expect(dayStatus(calendar, '2026-10-24')).toEqual({ lessonDay: true });
    expect(dayStatus(calendar, '2026-10-31').lessonDay).toBe(false);
    expect(dayStatus(calendar, '2026-12-26').lessonDay).toBe(false);
  });
});
