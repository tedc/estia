import { slotTimes, type TenantTransaction, timetableEntries } from '@registro/db';
import {
  type BellTime,
  classDayHours,
  type DayHour,
  entriesOn,
  isValidOn,
  parseClock,
} from '@registro/domain';
import { eq } from 'drizzle-orm';

/** The school's bell times valid on `date`. */
export async function bellTimesOn(tx: TenantTransaction, date: string): Promise<BellTime[]> {
  const rows = await tx.select().from(slotTimes);
  return rows
    .filter((r) => isValidOn(r, date))
    .map((r) => ({
      slot: r.slot,
      start: parseClock(r.startsAt) as number,
      end: parseClock(r.endsAt) as number,
    }));
}

/**
 * The hours a class has on `date`, at their clock times: its timetable that day placed at the
 * school's bell times. `null` when either is missing: then minutes are typed, not derived.
 */
export async function classHoursOn(
  tx: TenantTransaction,
  classGroupId: string,
  date: string,
): Promise<DayHour[] | null> {
  const entries = await tx
    .select()
    .from(timetableEntries)
    .where(eq(timetableEntries.classGroupId, classGroupId));
  return classDayHours(entriesOn(entries, date), await bellTimesOn(tx, date));
}
