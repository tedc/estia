import { describe, expect, it } from 'vitest';
import {
  hasWishes,
  solverWeekOf,
  type TeacherTerms,
  teacherTermsProblem,
  teachingLoadProblem,
  weekSettingsProblem,
  weekSlotsOf,
} from './timetable-planning';

const shortWeek = {
  days: [1, 2, 3, 4, 5],
  morningSlots: 6,
  afternoonDays: [2, 4],
  afternoonSlots: 2,
};
const terms = (over: Partial<TeacherTerms> = {}): TeacherTerms => ({
  unavailable: [],
  maxPerDay: null,
  freeDayAmong: [],
  startFrom: null,
  endBy: null,
  ...over,
});

describe('weekSettingsProblem', () => {
  it('accepts the short week with two afternoons and the week with Saturday', () => {
    expect(weekSettingsProblem(shortWeek)).toBeNull();
    expect(
      weekSettingsProblem({
        days: [1, 2, 3, 4, 5, 6],
        morningSlots: 5,
        afternoonDays: [],
        afternoonSlots: 0,
      }),
    ).toBeNull();
  });

  it('refuses weeks the generator cannot read', () => {
    expect(weekSettingsProblem({ ...shortWeek, days: [] })).toBe('no_days');
    expect(weekSettingsProblem({ ...shortWeek, days: [0, 1] })).toBe('bad_day');
    expect(weekSettingsProblem({ ...shortWeek, days: [1, 1, 2] })).toBe('duplicate_day');
    expect(weekSettingsProblem({ ...shortWeek, morningSlots: 9 })).toBe('bad_morning');
    expect(weekSettingsProblem({ ...shortWeek, afternoonDays: [6] })).toBe(
      'afternoon_outside_week',
    );
    expect(weekSettingsProblem({ ...shortWeek, afternoonSlots: 0 })).toBe(
      'afternoon_without_slots',
    );
    expect(weekSettingsProblem({ ...shortWeek, afternoonDays: [] })).toBe(
      'slots_without_afternoon',
    );
    expect(weekSettingsProblem({ ...shortWeek, morningSlots: 8, afternoonSlots: 5 })).toBe(
      'too_many_slots',
    );
  });

  it('gives the generator its week, sorted, without an empty afternoon', () => {
    expect(solverWeekOf({ ...shortWeek, days: [5, 1, 2, 3, 4], afternoonDays: [4, 2] })).toEqual({
      days: [1, 2, 3, 4, 5],
      morningSlots: 6,
      afternoon: { days: [2, 4], slots: 2 },
    });
    expect(solverWeekOf({ ...shortWeek, afternoonDays: [], afternoonSlots: 0 })).toEqual({
      days: [1, 2, 3, 4, 5],
      morningSlots: 6,
    });
    expect(weekSlotsOf(shortWeek, 2)).toBe(8);
    expect(weekSlotsOf(shortWeek, 6)).toBe(0);
  });
});

describe('teachingLoadProblem', () => {
  it('checks hours, block and daily maximum', () => {
    expect(teachingLoadProblem({ weeklyHours: 4, blockSize: 2, maxPerDay: 2 })).toBeNull();
    expect(teachingLoadProblem({ weeklyHours: 0, blockSize: null, maxPerDay: null })).toBe(
      'bad_hours',
    );
    expect(teachingLoadProblem({ weeklyHours: 4, blockSize: 4, maxPerDay: null })).toBe(
      'bad_block',
    );
    expect(teachingLoadProblem({ weeklyHours: 4, blockSize: null, maxPerDay: 0 })).toBe(
      'bad_max_per_day',
    );
    expect(teachingLoadProblem({ weeklyHours: 4, blockSize: 3, maxPerDay: 2 })).toBe(
      'block_over_max',
    );
  });
});

describe('teacherTermsProblem', () => {
  it('accepts hours away and wishes inside the week', () => {
    const t = terms({
      unavailable: [
        { day: 1, slot: 1 },
        { day: 2, slot: 8 },
      ],
      freeDayAmong: [1, 5],
      startFrom: 2,
    });
    expect(teacherTermsProblem(t, shortWeek)).toBeNull();
    expect(hasWishes(t)).toBe(true);
    expect(hasWishes(terms())).toBe(false);
  });

  it('refuses hours and days the school does not have', () => {
    expect(teacherTermsProblem(terms({ unavailable: [{ day: 1, slot: 7 }] }), shortWeek)).toBe(
      'unavailable_outside_week',
    );
    expect(teacherTermsProblem(terms({ unavailable: [{ day: 6, slot: 1 }] }), shortWeek)).toBe(
      'unavailable_outside_week',
    );
    expect(
      teacherTermsProblem(
        terms({
          unavailable: [
            { day: 1, slot: 1 },
            { day: 1, slot: 1 },
          ],
        }),
        shortWeek,
      ),
    ).toBe('duplicate_unavailable');
    expect(teacherTermsProblem(terms({ freeDayAmong: [6] }), shortWeek)).toBe(
      'free_day_outside_week',
    );
    expect(teacherTermsProblem(terms({ startFrom: 9 }), shortWeek)).toBe('bad_start');
    expect(teacherTermsProblem(terms({ startFrom: 4, endBy: 3 }), shortWeek)).toBe(
      'start_after_end',
    );
    const everyHour = [1, 2, 3, 4, 5].flatMap((day) =>
      Array.from({ length: weekSlotsOf(shortWeek, day) }, (_, i) => ({ day, slot: i + 1 })),
    );
    expect(teacherTermsProblem(terms({ unavailable: everyHour }), shortWeek)).toBe('no_hours_left');
  });
});
