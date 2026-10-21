import { describe, expect, it } from 'vitest';
import {
  checkSlotSpan,
  checkWeekdays,
  type DayEvent,
  expectedInRoom,
  permissionAppliesOn,
  presenceAt,
} from './presence';

const none = { events: [], outOfClass: [] };
const late = (slot: number | null, clock: number | null): DayEvent => ({
  kind: 'late_entry',
  slot,
  clock,
});
const exit = (slot: number | null, clock: number | null): DayEvent => ({
  kind: 'early_exit',
  slot,
  clock,
});

describe('presenceAt', () => {
  it('shows a suspended student as suspended, not absent', () => {
    expect(
      presenceAt(
        { events: [{ kind: 'absence', slot: null, clock: null }], outOfClass: [], suspended: true },
        { slot: 1, clock: null },
      ),
    ).toEqual({ status: 'suspended' });
  });

  it('is present with no acts', () => {
    expect(presenceAt(none, { slot: 1, clock: null })).toEqual({ status: 'present' });
  });

  it('is absent all day, or in the hour of an hourly absence only', () => {
    expect(
      presenceAt(
        { events: [{ kind: 'absence', slot: null, clock: null }], outOfClass: [] },
        { slot: 3, clock: null },
      ),
    ).toEqual({ status: 'absent' });
    const hourly = {
      events: [{ kind: 'hourly_absence' as const, slot: 2, clock: null }],
      outOfClass: [],
    };
    expect(presenceAt(hourly, { slot: 2, clock: null }).status).toBe('absent');
    expect(presenceAt(hourly, { slot: 3, clock: null }).status).toBe('present');
  });

  it('places a late entry by hour, or by clock when both are known', () => {
    const input = { events: [late(2, 9 * 60)], outOfClass: [] };
    expect(presenceAt(input, { slot: 1, clock: null }).status).toBe('not_yet_entered');
    expect(presenceAt(input, { slot: 2, clock: null }).status).toBe('present');
    expect(presenceAt(input, { slot: 2, clock: 8 * 60 + 58 }).status).toBe('not_yet_entered');
    expect(presenceAt(input, { slot: 2, clock: 9 * 60 }).status).toBe('present');
  });

  it('places an early exit by hour, or by clock when both are known', () => {
    const input = { events: [exit(4, 11 * 60 + 30)], outOfClass: [] };
    expect(presenceAt(input, { slot: 3, clock: null }).status).toBe('present');
    expect(presenceAt(input, { slot: 4, clock: null }).status).toBe('exited');
    expect(presenceAt(input, { slot: 4, clock: 11 * 60 + 10 }).status).toBe('present');
    expect(presenceAt(input, { slot: 4, clock: 11 * 60 + 30 }).status).toBe('exited');
  });

  it('takes an event with no hour and no clock as already happened', () => {
    expect(
      presenceAt({ events: [late(null, null)], outOfClass: [] }, { slot: 1, clock: null }).status,
    ).toBe('present');
    expect(
      presenceAt({ events: [exit(null, null)], outOfClass: [] }, { slot: 1, clock: null }).status,
    ).toBe('exited');
  });

  it('shows an activity out of class in its hours, after any absence', () => {
    const input = { events: [], outOfClass: [{ fromSlot: 2, toSlot: 3, kind: 'pcto' as const }] };
    expect(presenceAt(input, { slot: 2, clock: null })).toEqual({
      status: 'out_of_class',
      activity: 'pcto',
    });
    expect(presenceAt(input, { slot: 4, clock: null }).status).toBe('present');
    expect(
      presenceAt(
        { ...input, events: [{ kind: 'hourly_absence', slot: 2, clock: null }] },
        { slot: 2, clock: null },
      ).status,
    ).toBe('absent');
  });
});

describe('religion hours', () => {
  const religion = { slot: 4, clock: null, religionHour: true };

  it('keeps out of the room who does not attend religion, only in religion hours', () => {
    const input = { events: [], outOfClass: [], religionChoice: 'leave_school' as const };
    expect(presenceAt(input, religion)).toEqual({
      status: 'not_attending_religion',
      choice: 'leave_school',
    });
    expect(presenceAt(input, { slot: 4, clock: null }).status).toBe('present');
  });

  it('keeps in the room who attends religion, or made no recorded choice', () => {
    expect(
      presenceAt({ events: [], outOfClass: [], religionChoice: 'catholic_religion' }, religion)
        .status,
    ).toBe('present');
    expect(presenceAt(none, religion).status).toBe('present');
  });

  it('lets an absence win over the choice', () => {
    expect(
      presenceAt(
        {
          events: [{ kind: 'absence', slot: null, clock: null }],
          outOfClass: [],
          religionChoice: 'alternative_activity',
        },
        religion,
      ).status,
    ).toBe('absent');
  });
});

describe('standing permissions', () => {
  const permission = {
    kind: 'early_exit' as const,
    weekdays: [1, 3],
    startsOn: '2026-09-14',
    endsOn: '2027-06-10',
  };

  it.each([
    ['2026-10-19', true], // Monday
    ['2026-10-20', false], // Tuesday
    ['2026-10-21', true], // Wednesday
    ['2026-09-07', false], // Monday before it starts
    ['2027-06-14', false], // Monday after it ends
  ])('applies on %s: %s', (date, applies) => {
    expect(permissionAppliesOn(permission, date)).toBe(applies);
  });

  it.each([
    [[1, 5], true],
    [[], false],
    [[0], false],
    [[8], false],
    [[2, 2], false],
  ])('weekdays %j: %s', (weekdays, ok) => {
    expect(checkWeekdays(weekdays)).toBe(ok);
  });
});

describe('checkSlotSpan', () => {
  it.each([
    [1, 1, true],
    [2, 5, true],
    [5, 2, false],
    [0, 2, false],
    [3, 13, false],
  ])('%i–%i: %s', (from, to, ok) => {
    expect(checkSlotSpan(from, to)).toBe(ok);
  });
});

describe('expectedInRoom', () => {
  it('keeps only who is in the room at that moment', () => {
    const students = [{ id: 'stu_a' }, { id: 'stu_b' }, { id: 'stu_c' }, { id: 'stu_d' }];
    const inputs = new Map([
      ['stu_a', { events: [], outOfClass: [] }],
      ['stu_b', { events: [late(3, 10 * 60 + 5)], outOfClass: [] }],
      ['stu_c', { events: [], outOfClass: [], religionChoice: 'leave_school' as const }],
    ]);
    const { expected, away } = expectedInRoom(students, inputs, {
      slot: 3,
      clock: 10 * 60,
      religionHour: true,
    });
    expect(expected.map((s) => s.id)).toEqual(['stu_a', 'stu_d']);
    expect(away.map((a) => [a.student.id, a.presence.status])).toEqual([
      ['stu_b', 'not_yet_entered'],
      ['stu_c', 'not_attending_religion'],
    ]);
  });
});
