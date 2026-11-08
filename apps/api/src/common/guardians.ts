import {
  adultStudentConsents,
  guardianships,
  schools,
  students,
  type TenantTransaction,
} from '@registro/db';
import {
  type AdultStudentConsent,
  DEFAULT_GUARDIAN_POLICY,
  type GuardianArea,
  type GuardianPolicy,
  guardianMay,
  isAdult,
} from '@registro/domain';
import { and, desc, eq, inArray } from 'drizzle-orm';

/** What the school decided for the guardians of students of age. */
export async function guardianPolicy(tx: TenantTransaction): Promise<GuardianPolicy> {
  const [school] = await tx
    .select({
      adultAccess: schools.adultGuardianAccess,
      adultGuardiansCanJustify: schools.adultGuardiansCanJustify,
      adultStudentsChoose: schools.adultStudentsChoose,
    })
    .from(schools);
  return school ?? DEFAULT_GUARDIAN_POLICY;
}

export interface StoredConsent extends AdultStudentConsent {
  id: string;
  decidedAt: Date;
}

/**
 * The choices of students of age about their guardians, latest first, for some students (all of
 * them with `null`).
 */
export async function consentHistory(
  tx: TenantTransaction,
  studentIds: readonly string[] | null,
): Promise<(StoredConsent & { studentId: string })[]> {
  if (studentIds !== null && studentIds.length === 0) return [];
  return tx
    .select({
      id: adultStudentConsents.id,
      studentId: adultStudentConsents.studentId,
      record: adultStudentConsents.record,
      communications: adultStudentConsents.communications,
      decidedAt: adultStudentConsents.createdAt,
    })
    .from(adultStudentConsents)
    .where(studentIds ? inArray(adultStudentConsents.studentId, [...studentIds]) : undefined)
    .orderBy(desc(adultStudentConsents.createdAt), desc(adultStudentConsents.id));
}

/** The choice in force of each student who made one: the latest stands. */
export async function studentConsents(
  tx: TenantTransaction,
  studentIds: readonly string[] | null,
): Promise<Map<string, StoredConsent>> {
  const latest = new Map<string, StoredConsent>();
  for (const { studentId, ...c } of await consentHistory(tx, studentIds))
    if (!latest.has(studentId)) latest.set(studentId, c);
  return latest;
}

/** Only the students of age count, and only when the school lets them choose. */
async function consentsFor(
  tx: TenantTransaction,
  rows: readonly { g: typeof guardianships.$inferSelect; birthDate: string }[],
  policy: GuardianPolicy,
  on: string,
): Promise<Map<string, StoredConsent>> {
  if (!policy.adultStudentsChoose) return new Map();
  const adults = [
    ...new Set(rows.filter((r) => isAdult(r.birthDate, on)).map((r) => r.g.studentId)),
  ];
  return studentConsents(tx, adults);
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
  const consents = await consentsFor(tx, rows, policy, on);
  return new Set(
    rows
      .filter((r) => guardianMay(area, factsOf(r.g, r.birthDate, on, consents), policy))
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
  const consents = await consentsFor(tx, rows, policy, on);
  return [
    ...new Set(
      rows
        .filter((r) =>
          guardianMay('communications', factsOf(r.g, r.birthDate, on, consents), policy),
        )
        .map((r) => r.g.userId),
    ),
  ];
}

function factsOf(
  g: typeof guardianships.$inferSelect,
  birthDate: string,
  on: string,
  consents: ReadonlyMap<string, AdultStudentConsent>,
) {
  return {
    accessDenied: g.accessDenied,
    canJustify: g.canJustify,
    receivesCommunications: g.receivesCommunications,
    studentIsAdult: isAdult(birthDate, on),
    studentConsent: consents.get(g.studentId) ?? null,
  };
}
