import type { SlotTime } from '@registro/contracts';
import { minutesOfClock } from './format';

export interface SlotClock {
  slot: number;
  startsAt: string;
  endsAt: string;
}

/**
 * The bell schedule of a day as the school set it (`GET /slot-times`); without one, hours of
 * 60 minutes from 08:00 so the page still reads, labelled as an estimate by the caller.
 */
export function bellSchedule(slotTimes: SlotTime[], count = 6): SlotClock[] {
  const known = new Map(slotTimes.map((s) => [s.slot, s]));
  const last = Math.max(count, ...slotTimes.map((s) => s.slot));
  return Array.from({ length: last }, (_, i) => {
    const slot = i + 1;
    const found = known.get(slot);
    if (found) return { slot, startsAt: found.startsAt, endsAt: found.endsAt };
    const start = 8 * 60 + i * 60;
    return { slot, startsAt: clock(start), endsAt: clock(start + 60) };
  });
}

function clock(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export type SlotPhase = 'past' | 'now' | 'future';

export function phaseOf(
  bell: SlotClock,
  nowClock: string,
  isToday: boolean,
  isPast: boolean,
): SlotPhase {
  if (!isToday) return isPast ? 'past' : 'future';
  const now = minutesOfClock(nowClock);
  if (now >= minutesOfClock(bell.endsAt)) return 'past';
  if (now >= minutesOfClock(bell.startsAt)) return 'now';
  return 'future';
}

/** The hour running at `nowClock`, if any. */
export function currentSlot(bells: SlotClock[], nowClock: string): number | null {
  const now = minutesOfClock(nowClock);
  const found = bells.find(
    (b) => now >= minutesOfClock(b.startsAt) && now < minutesOfClock(b.endsAt),
  );
  return found?.slot ?? null;
}
