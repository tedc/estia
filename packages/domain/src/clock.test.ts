import { describe, expect, it } from 'vitest';
import {
  classDayHours,
  formatClock,
  missedMinutes,
  parseClock,
  slotAtClock,
  slotAtMoment,
} from './clock';

const BELLS = [
  { slot: 1, start: 8 * 60, end: 8 * 60 + 55 },
  { slot: 2, start: 8 * 60 + 55, end: 9 * 60 + 50 },
  { slot: 3, start: 10 * 60, end: 10 * 60 + 55 },
];

describe('parseClock and formatClock', () => {
  it.each([
    ['08:10', 490],
    ['08:10:00', 490],
    ['00:00', 0],
    ['23:59', 1439],
  ])('reads %s', (value, minutes) => {
    expect(parseClock(value)).toBe(minutes);
    expect(formatClock(minutes)).toBe(value.slice(0, 5));
  });

  it.each(['8:10', '24:00', '12:60', '', 'mezzogiorno'])('refuses %s', (value) => {
    expect(parseClock(value)).toBeNull();
  });
});

describe('classDayHours', () => {
  it('places the timetable at the bell times, counting co-teaching once', () => {
    expect(
      classDayHours(
        [
          { slot: 2, durationMinutes: 55 },
          { slot: 1, durationMinutes: 55 },
          { slot: 1, durationMinutes: 55 },
        ],
        BELLS,
      ),
    ).toEqual([
      { slot: 1, start: 480, end: 535 },
      { slot: 2, start: 535, end: 590 },
    ]);
  });

  it('is unknown without a timetable or with a slot that has no bell time', () => {
    expect(classDayHours([], BELLS)).toBeNull();
    expect(classDayHours([{ slot: 5, durationMinutes: 60 }], BELLS)).toBeNull();
  });
});

describe('missedMinutes and slotAtClock', () => {
  const hours = classDayHours(
    [1, 2, 3].map((slot) => ({ slot, durationMinutes: 55 })),
    BELLS,
  ) as NonNullable<ReturnType<typeof classDayHours>>;

  it('counts the lessons before a late entry, the break excluded', () => {
    expect(missedMinutes('late_entry', parseClock('09:00') as number, hours)).toBe(60);
    // Entering during the break after the second hour: two full hours missed.
    expect(missedMinutes('late_entry', parseClock('09:55') as number, hours)).toBe(110);
    expect(slotAtClock(parseClock('09:55') as number, hours)).toBe(3);
  });

  it('counts the lessons after an early exit', () => {
    expect(missedMinutes('early_exit', parseClock('10:30') as number, hours)).toBe(25);
    expect(slotAtClock(parseClock('10:30') as number, hours)).toBe(3);
    expect(missedMinutes('early_exit', parseClock('07:30') as number, hours)).toBe(165);
  });

  it('is zero outside the lessons, and there is no hour after the last', () => {
    expect(missedMinutes('late_entry', parseClock('07:50') as number, hours)).toBe(0);
    expect(missedMinutes('early_exit', parseClock('11:00') as number, hours)).toBe(0);
    expect(slotAtClock(parseClock('11:00') as number, hours)).toBeNull();
  });
});

describe('slotAtMoment', () => {
  it.each([
    ['08:30', 1],
    ['08:55', 2],
    ['09:55', 2], // break after the second hour: still that class
    ['10:10', 3],
    ['07:45', null],
    ['11:00', null],
  ])('at %s the class is in hour %s', (clock, slot) => {
    expect(slotAtMoment(parseClock(clock) as number, BELLS)).toBe(slot);
  });
});
