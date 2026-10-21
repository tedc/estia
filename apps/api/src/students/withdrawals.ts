import { classGroups, enrollments, schoolYears, type TenantTransaction } from '@registro/db';
import { withdrawalEffect } from '@registro/domain';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';

/**
 * The students of a class who withdrew after the deadline (15 March, `withdrawalEffect`): they stay
 * in the final scrutinio with the year not valid (SEG-3). By student, the day of the withdrawal.
 */
export async function lateWithdrawals(
  tx: TenantTransaction,
  classGroupId: string,
  studentIds?: readonly string[],
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (studentIds && studentIds.length === 0) return result;
  const rows = await tx
    .select({
      studentId: enrollments.studentId,
      endsOn: enrollments.endsOn,
      yearStartsOn: schoolYears.startsOn,
    })
    .from(enrollments)
    .innerJoin(classGroups, eq(classGroups.id, enrollments.classGroupId))
    .innerJoin(schoolYears, eq(schoolYears.id, classGroups.schoolYearId))
    .where(
      and(
        eq(enrollments.classGroupId, classGroupId),
        eq(enrollments.endReason, 'withdrawn'),
        isNotNull(enrollments.endsOn),
        studentIds ? inArray(enrollments.studentId, [...studentIds]) : undefined,
      ),
    );
  for (const r of rows)
    if (r.endsOn && withdrawalEffect(r.endsOn, r.yearStartsOn) === 'scrutinised_year_invalid')
      result.set(r.studentId, r.endsOn);
  return result;
}
