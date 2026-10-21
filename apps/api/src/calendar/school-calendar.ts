import {
  calendarClosures,
  calendarExtraDays,
  classGroups,
  schools,
  schoolYears,
  type TenantTransaction,
} from '@registro/db';
import {
  type Closure,
  closureApplies,
  DEFAULT_LESSON_WEEKDAYS,
  dayStatus,
  type LessonCalendar,
} from '@registro/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { schoolClosed } from '../common/api-errors';

type ClassRow = Pick<typeof classGroups.$inferSelect, 'id' | 'schoolYearId' | 'campusId'>;

/** The school's calendar settings (lesson weekdays, basis of the monte ore). */
export async function calendarSettings(tx: TenantTransaction) {
  const [school] = await tx
    .select({
      lessonWeekdays: schools.lessonWeekdays,
      annualMinutesBasis: schools.annualMinutesBasis,
    })
    .from(schools);
  return {
    lessonWeekdays: school?.lessonWeekdays ?? [...DEFAULT_LESSON_WEEKDAYS],
    annualMinutesBasis: school?.annualMinutesBasis ?? ('calendar' as const),
  };
}

/** Closures of a school year still standing. */
export async function closuresOfYear(tx: TenantTransaction, schoolYearId: string) {
  return tx
    .select()
    .from(calendarClosures)
    .where(
      and(eq(calendarClosures.schoolYearId, schoolYearId), isNull(calendarClosures.cancelledAt)),
    );
}

/**
 * The lesson calendar of a year for the whole school (`classGroup` omitted: only closures of the
 * whole school) or for one class (also those of its campus and its own).
 */
export async function lessonCalendar(
  tx: TenantTransaction,
  schoolYearId: string,
  classGroup?: ClassRow,
): Promise<LessonCalendar | null> {
  const [year] = await tx.select().from(schoolYears).where(eq(schoolYears.id, schoolYearId));
  if (!year) return null;
  const settings = await calendarSettings(tx);
  const closures: Closure[] = (await closuresOfYear(tx, schoolYearId))
    .filter((c) =>
      classGroup
        ? closureApplies(c, { classGroupId: classGroup.id, campusId: classGroup.campusId })
        : c.campusId === null && c.classGroupId === null,
    )
    .map((c) => ({
      kind: c.kind,
      startsOn: c.startsOn,
      endsOn: c.endsOn,
      campusId: c.campusId,
      classGroupId: c.classGroupId,
      description: c.description,
    }));
  const extraDays = (
    await tx
      .select()
      .from(calendarExtraDays)
      .where(
        and(
          eq(calendarExtraDays.schoolYearId, schoolYearId),
          isNull(calendarExtraDays.cancelledAt),
        ),
      )
  )
    .filter((d) =>
      classGroup
        ? closureApplies(d, { classGroupId: classGroup.id, campusId: classGroup.campusId })
        : d.campusId === null && d.classGroupId === null,
    )
    .map((d) => ({ date: d.date, description: d.description }));
  return {
    lessonsStartOn: year.lessonsStartOn,
    lessonsEndOn: year.lessonsEndOn,
    yearStartsOn: year.startsOn,
    yearEndsOn: year.endsOn,
    weekdays: settings.lessonWeekdays,
    closures,
    extraDays,
  };
}

/** Whether a class has lessons on `date`, and if not why. */
export async function classDayStatus(tx: TenantTransaction, classGroup: ClassRow, date: string) {
  const calendar = await lessonCalendar(tx, classGroup.schoolYearId, classGroup);
  return calendar ? dayStatus(calendar, date) : ({ lessonDay: true } as const);
}

/**
 * Refuses an act of the register on a day the class is closed: a national holiday or a closure
 * of the school, its plesso or the class. Days outside the lessons or off the lesson weekdays
 * are left to the other checks.
 */
export async function requireOpenDay(
  tx: TenantTransaction,
  classGroupId: string,
  date: string,
): Promise<void> {
  const [classGroup] = await tx.select().from(classGroups).where(eq(classGroups.id, classGroupId));
  if (!classGroup) return;
  const status = await classDayStatus(tx, classGroup, date);
  if (status.lessonDay) return;
  if (status.reason === 'outside_lessons' || status.reason === 'not_a_lesson_weekday') return;
  throw schoolClosed(status.name);
}
