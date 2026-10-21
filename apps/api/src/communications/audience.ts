import type { Audience } from '@registro/contracts';
import {
  classGroups,
  enrollments,
  memberships,
  schoolYears,
  students,
  type TenantTransaction,
  teachings,
} from '@registro/db';
import { rolesWith } from '@registro/domain';
import { and, eq, gte, inArray, isNotNull, isNull, lte, or } from 'drizzle-orm';
import { badRequest } from '../common/api-errors';
import { communicationGuardians } from '../common/guardians';

/** The people an audience means today, without duplicates. */
export async function resolveAudience(
  tx: TenantTransaction,
  audience: Audience,
  today: string,
): Promise<string[]> {
  const ids = new Set<string>();
  const activeMember = and(
    or(isNull(memberships.startsOn), lte(memberships.startsOn, today)),
    or(isNull(memberships.endsOn), gte(memberships.endsOn, today)),
  );
  if (audience.scope === 'school') {
    const rows = await tx
      .select({ userId: memberships.userId, role: memberships.role })
      .from(memberships)
      .where(and(inArray(memberships.role, audience.roles), activeMember));
    // A guardian receives as a guardian only through a guardianship that allows it.
    const eligible = audience.roles.includes('guardian')
      ? new Set(await communicationGuardians(tx, null, today))
      : new Set<string>();
    for (const r of rows) if (r.role !== 'guardian' || eligible.has(r.userId)) ids.add(r.userId);
    return [...ids];
  }
  if (audience.scope === 'people') {
    const wanted = [...new Set(audience.userIds)];
    const rows = await tx
      .select({ userId: memberships.userId })
      .from(memberships)
      .where(and(inArray(memberships.userId, wanted), activeMember));
    for (const r of rows) ids.add(r.userId);
    if (ids.size !== wanted.length)
      throw badRequest('unknown_recipient', 'Ogni destinatario deve far parte della scuola.');
    return [...ids];
  }

  // A class, or every class of a plesso in the school year under way.
  const classIds =
    audience.scope === 'class'
      ? [audience.classGroupId]
      : (
          await tx
            .select({ id: classGroups.id })
            .from(classGroups)
            .innerJoin(schoolYears, eq(schoolYears.id, classGroups.schoolYearId))
            .where(
              and(
                eq(classGroups.campusId, audience.campusId),
                lte(schoolYears.startsOn, today),
                gte(schoolYears.endsOn, today),
              ),
            )
        ).map((r) => r.id);
  // The personnel assigned to the plesso (collaboratori scolastici, assistants), not to another.
  if (audience.scope === 'campus' && (audience.include as readonly string[]).includes('staff')) {
    const rows = await tx
      .select({ userId: memberships.userId, role: memberships.role })
      .from(memberships)
      .where(and(eq(memberships.campusId, audience.campusId), activeMember));
    const staff = rolesWith('staff.member');
    for (const r of rows) if (staff.includes(r.role)) ids.add(r.userId);
  }
  if (classIds.length === 0) return [...ids];
  const enrolled = and(
    inArray(enrollments.classGroupId, classIds),
    lte(enrollments.startsOn, today),
    or(isNull(enrollments.endsOn), gte(enrollments.endsOn, today)),
  );
  if (audience.include.includes('teachers')) {
    const rows = await tx
      .select({ userId: teachings.teacherId })
      .from(teachings)
      .where(
        and(
          inArray(teachings.classGroupId, classIds),
          or(isNull(teachings.startsOn), lte(teachings.startsOn, today)),
          or(isNull(teachings.endsOn), gte(teachings.endsOn, today)),
        ),
      );
    for (const r of rows) ids.add(r.userId);
  }
  if (audience.include.includes('guardians')) {
    const rows = await tx
      .select({ studentId: enrollments.studentId })
      .from(enrollments)
      .where(enrolled);
    for (const userId of await communicationGuardians(
      tx,
      rows.map((r) => r.studentId),
      today,
    ))
      ids.add(userId);
  }
  if (audience.include.includes('students')) {
    const rows = await tx
      .select({ userId: students.userId })
      .from(students)
      .innerJoin(enrollments, eq(enrollments.studentId, students.id))
      .where(and(enrolled, isNotNull(students.userId)));
    for (const r of rows) if (r.userId) ids.add(r.userId);
  }
  return [...ids];
}
