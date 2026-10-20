import { describe, expect, it } from 'vitest';
import { checkSlotSpan, type DayEvent, presenceAt } from './presence';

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
