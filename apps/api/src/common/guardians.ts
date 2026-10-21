import { guardianships, schools, students, type TenantTransaction } from '@registro/db';
import {
  DEFAULT_GUARDIAN_POLICY,
  type GuardianArea,
  type GuardianPolicy,
  guardianMay,
  isAdult,
} from '@registro/domain';
import { and, eq, inArray } from 'drizzle-orm';

/** What the school decided for the guardians of students of age. */
export async function guardianPolicy(tx: TenantTransaction): Promise<GuardianPolicy> {
  const [school] = await tx
    .select({
      adultAccess: schools.adultGuardianAccess,
      adultGuardiansCanJustify: schools.adultGuardiansCanJustify,
    })
    .from(schools);
  return school ?? DEFAULT_GUARDIAN_POLICY;
}

/** Whether `userId` is a guardian of the student who may act in `area` on `on`. */
export async function guardianMayAct(
  tx: TenantTransaction,
  userId: string,
  studentId: string,
  area: GuardianArea,
  on: string,
): Promise<boolean> {
  return (await guardedStudents(tx, userId, [studentId], area, on)).has(studentId);
}

/** Of the given students, those `userId` is a guardian of and may act on in `area`. */
export async function guardedStudents(
  tx: TenantTransaction,
  userId: string,
  studentIds: readonly string[] | null,
  area: GuardianArea,
  on: string,
): Promise<Set<string>> {
  const rows = await tx
    .select({ g: guardianships, birthDate: students.birthDate })
    .from(guardianships)
    .innerJoin(students, eq(students.id, guardianships.studentId))
    .where(
      and(
        eq(guardianships.userId, userId),
        studentIds ? inArray(guardianships.studentId, [...studentIds]) : undefined,
      ),
    );
  if (rows.length === 0) return new Set();
  const policy = await guardianPolicy(tx);
  return new Set(
    rows
      .filter((r) => guardianMay(area, factsOf(r.g, r.birthDate, on), policy))
      .map((r) => r.g.studentId),
  );
}

/**
 * The guardians who receive communications for some students (all of them with `null`): court-excluded guardians never,
 * guardians of students of age as the school decided.
 */
export async function communicationGuardians(
  tx: TenantTransaction,
  studentIds: readonly string[] | null,
  on: string,
): Promise<string[]> {
  if (studentIds !== null && studentIds.length === 0) return [];
  const rows = await tx
    .select({ g: guardianships, birthDate: students.birthDate })
    .from(guardianships)
    .innerJoin(students, eq(students.id, guardianships.studentId))
    .where(studentIds ? inArray(guardianships.studentId, [...studentIds]) : undefined);
  const policy = await guardianPolicy(tx);
  return [
    ...new Set(
      rows
        .filter((r) => guardianMay('communications', factsOf(r.g, r.birthDate, on), policy))
        .map((r) => r.g.userId),
    ),
  ];
}

function factsOf(g: typeof guardianships.$inferSelect, birthDate: string, on: string) {
  return {
    accessDenied: g.accessDenied,
    canJustify: g.canJustify,
    receivesCommunications: g.receivesCommunications,
    studentIsAdult: isAdult(birthDate, on),
  };
}
