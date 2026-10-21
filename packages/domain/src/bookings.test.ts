import { describe, expect, it } from 'vitest';
import { checkResourceBooking, intervalsOverlap } from './bookings';

const at = (time: string) => new Date(`2026-11-05T${time}:00Z`);

describe('checkResourceBooking', () => {
  const now = new Date('2026-10-21T10:00:00Z');
  it('wants a future interval in order, not longer than a day', () => {
    expect(checkResourceBooking({ startsAt: at('08:00'), endsAt: at('10:00'), now })).toEqual({
      ok: true,
    });
    expect(checkResourceBooking({ startsAt: at('10:00'), endsAt: at('10:00'), now })).toMatchObject(
      {
        reason: 'ends_before_start',
      },
    );
    expect(
      checkResourceBooking({
        startsAt: new Date('2026-10-20T08:00:00Z'),
        endsAt: new Date('2026-10-20T09:00:00Z'),
        now,
      }),
    ).toMatchObject({ reason: 'in_the_past' });
    expect(checkResourceBooking({ startsAt: at('07:00'), endsAt: at('16:00'), now })).toMatchObject(
      {
        reason: 'too_long',
      },
    );
  });
});

describe('intervalsOverlap', () => {
  it('treats touching intervals as free', () => {
    expect(
      intervalsOverlap(
        { startsAt: at('08:00'), endsAt: at('09:00') },
        { startsAt: at('09:00'), endsAt: at('10:00') },
      ),
    ).toBe(false);
    expect(
      intervalsOverlap(
        { startsAt: at('08:00'), endsAt: at('09:30') },
        { startsAt: at('09:00'), endsAt: at('10:00') },
      ),
    ).toBe(true);
  });
});
