import { studentAnnualMinutes, type TenantTransaction } from '@registro/db';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';

/**
 * The students' own monte ore in a school year (TT-2): by student, the minutes of the latest
 * entry not cancelled. A student without one is not in the map (the class monte ore applies).
 */
export async function personalMinutesOf(
  tx: TenantTransaction,
  schoolYearId: string,
  studentIds: readonly string[],
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (studentIds.length === 0) return result;
  const rows = await tx
    .select({
      studentId: studentAnnualMinutes.studentId,
      minutes: studentAnnualMinutes.annualMinutes,
    })
    .from(studentAnnualMinutes)
    .where(
      and(
        eq(studentAnnualMinutes.schoolYearId, schoolYearId),
        inArray(studentAnnualMinutes.studentId, [...studentIds]),
        isNull(studentAnnualMinutes.cancelledAt),
      ),
    )
    .orderBy(desc(studentAnnualMinutes.createdAt), desc(studentAnnualMinutes.id));
  for (const r of rows) if (!result.has(r.studentId)) result.set(r.studentId, r.minutes);
  return result;
}
