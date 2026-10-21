import { classGroups, slotTimes, type TenantTransaction, timetableEntries } from '@registro/db';
import {
  type BellTime,
  classDayHours,
  type DayHour,
  entriesOn,
  isValidOn,
  parseClock,
} from '@registro/domain';
import { eq } from 'drizzle-orm';

/**
 * The bell times valid on `date`: the school's, or for a plesso that has its own times, those of
 * the plesso (slot by slot; a slot it does not set keeps the school's time).
 */
export async function bellTimesOn(
  tx: TenantTransaction,
  date: string,
  campusId: string | null = null,
): Promise<BellTime[]> {
  const rows = (await tx.select().from(slotTimes)).filter((r) => isValidOn(r, date));
  const school = rows.filter((r) => r.campusId === null);
  const campus = campusId ? rows.filter((r) => r.campusId === campusId) : [];
  const bySlot = new Map(school.map((r) => [r.slot, r]));
  for (const r of campus) bySlot.set(r.slot, r);
  return [...bySlot.values()]
    .sort((a, b) => a.slot - b.slot)
    .map((r) => ({
      slot: r.slot,
      start: parseClock(r.startsAt) as number,
      end: parseClock(r.endsAt) as number,
    }));
}

/** The plesso of a class, for its bell times. */
export async function campusOfClass(
  tx: TenantTransaction,
  classGroupId: string,
): Promise<string | null> {
  const [row] = await tx
    .select({ campusId: classGroups.campusId })
    .from(classGroups)
    .where(eq(classGroups.id, classGroupId));
  return row?.campusId ?? null;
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
  return classDayHours(
    entriesOn(entries, date),
    await bellTimesOn(tx, date, await campusOfClass(tx, classGroupId)),
  );
}
