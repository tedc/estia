import type { StudentPlanVersion } from '@registro/contracts';
import {
  classGroups,
  courses,
  enrollments,
  schoolYears,
  studentPlanApprovals,
  studentPlanSignatures,
  studentPlans,
  type TenantTransaction,
  users,
} from '@registro/db';
import { measuresInForce, type PlanMeasure } from '@registro/domain';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

type PlanRow = typeof studentPlans.$inferSelect;

/**
 * The class of a student in a school year (the latest enrollment of that year), with its level
 * and whether its course is vocational (its students have a PFI).
 */
export async function enrollmentInYear(
  tx: TenantTransaction,
  studentId: string,
  schoolYearId: string,
) {
  const [row] = await tx
    .select({
      classGroupId: classGroups.id,
      level: classGroups.level,
      section: classGroups.section,
      vocational: courses.vocational,
    })
    .from(enrollments)
    .innerJoin(classGroups, eq(classGroups.id, enrollments.classGroupId))
    .leftJoin(courses, eq(courses.id, classGroups.courseId))
    .where(and(eq(enrollments.studentId, studentId), eq(classGroups.schoolYearId, schoolYearId)))
    .orderBy(desc(enrollments.startsOn))
    .limit(1);
  return row ? { ...row, vocational: row.vocational === true } : null;
}

/** The approvals standing (not annulled) for these versions, by version. */
export async function approvalsOf(tx: TenantTransaction, planIds: readonly string[]) {
  if (planIds.length === 0) return new Map<string, StudentPlanVersion['approval']>();
  const rows = await tx
    .select({ a: studentPlanApprovals, name: users.displayName })
    .from(studentPlanApprovals)
    .innerJoin(users, eq(users.id, studentPlanApprovals.approvedBy))
    .where(
      and(
        inArray(studentPlanApprovals.planId, [...planIds]),
        isNull(studentPlanApprovals.cancelledAt),
      ),
    );
  return new Map(
    rows.map(({ a, name }) => [
      a.planId,
      {
        id: a.id,
        stage: a.stage,
        decidedOn: a.decidedOn,
        meetingId: a.meetingId,
        approvedBy: a.approvedBy,
        approvedByName: name,
        recordedAt: a.createdAt.toISOString(),
      },
    ]),
  );
}

/**
 * The versions of a student's plans with their approval, the family's signatures and which one
 * is in force for each kind (packages/domain › measuresInForce).
 */
export async function planVersions(
  tx: TenantTransaction,
  studentId: string,
  filter?: { planId?: string },
): Promise<(StudentPlanVersion & { row: PlanRow })[]> {
  const author = alias(users, 'author');
  const all = await tx
    .select({
      plan: studentPlans,
      authorName: author.displayName,
      yearStartsOn: schoolYears.startsOn,
    })
    .from(studentPlans)
    .innerJoin(author, eq(author.id, studentPlans.authorId))
    .innerJoin(schoolYears, eq(schoolYears.id, studentPlans.schoolYearId))
    .where(eq(studentPlans.studentId, studentId))
    .orderBy(asc(studentPlans.kind), asc(studentPlans.schoolYearId), asc(studentPlans.version));
  const approvals = await approvalsOf(
    tx,
    all.map((r) => r.plan.id),
  );
  const inForce = new Set(
    measuresInForce(
      all.map((r) => ({
        id: r.plan.id,
        kind: r.plan.kind,
        version: r.plan.version,
        yearStartsOn: r.yearStartsOn,
        measures: r.plan.measures as PlanMeasure[],
        approved: approvals.has(r.plan.id),
      })),
    ).plans.map((p) => p.id),
  );
  const rows = filter?.planId ? all.filter((r) => r.plan.id === filter.planId) : all;
  const signatures =
    rows.length === 0
      ? []
      : await tx
          .select({ s: studentPlanSignatures, name: users.displayName })
          .from(studentPlanSignatures)
          .innerJoin(users, eq(users.id, studentPlanSignatures.userId))
          .where(
            inArray(
              studentPlanSignatures.planId,
              rows.map((r) => r.plan.id),
            ),
          )
          .orderBy(asc(studentPlanSignatures.createdAt));
  return rows.map((r) => ({
    row: r.plan,
    id: r.plan.id,
    studentId: r.plan.studentId,
    schoolYearId: r.plan.schoolYearId,
    kind: r.plan.kind,
    version: r.plan.version,
    authorId: r.plan.authorId,
    authorName: r.authorName,
    createdAt: r.plan.createdAt.toISOString(),
    approval: approvals.get(r.plan.id) ?? null,
    signatures: signatures
      .filter(({ s }) => s.planId === r.plan.id)
      .map(({ s, name }) => ({
        userId: s.userId,
        displayName: name,
        kind: s.kind,
        signedAt: s.createdAt.toISOString(),
      })),
    inForce: inForce.has(r.plan.id),
  }));
}
