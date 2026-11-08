import type { PlanDeadlineRow, PlanRemindersResult } from '@registro/contracts';
import {
  classGroups,
  collegialBodies,
  courses,
  enrollments,
  memberships,
  pfiTutors,
  planDeadlineReminders,
  schools,
  schoolYears,
  studentPlanApprovals,
  studentPlanNeeds,
  studentPlans,
  students,
  type TenantTransaction,
} from '@registro/db';
import {
  DEFAULT_PLAN_REMINDER_DAYS,
  DEFAULT_PLAN_REMINDER_TO,
  type PlanDeadlines as DomainPlanDeadlines,
  milestoneStatus,
  newId,
  PLAN_REMINDER_RECIPIENTS,
  type PlanReminderRecipient,
  planDeadlines,
  planMilestones,
  reminderDue,
  reminderRecipientsFor,
  type StudentPlanKind,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import type { ActionRecord } from '../common/actions';
import { remind } from '../common/notify';

/** The school's columns of each deadline (MM-DD, null = the default of the domain). */
export const DEADLINE_COLUMNS = {
  peiInitial: 'peiInitialDueOn',
  peiInterim: 'peiInterimDueOn',
  peiFinal: 'peiFinalDueOn',
  pdpInitial: 'pdpInitialDueOn',
  pfiInitial: 'pfiInitialDueOn',
  pfiFinal: 'pfiFinalDueOn',
} as const satisfies Record<keyof DomainPlanDeadlines, keyof typeof schools.$inferSelect>;

/** The school's reminder: days before (null = none) and who gets it, as it chose. */
export interface PlanReminderSettings {
  reminderDays: number | null;
  reminderTo: PlanReminderRecipient[];
}

export async function schoolDeadlines(tx: TenantTransaction): Promise<DomainPlanDeadlines> {
  const [school] = await tx.select().from(schools);
  return planDeadlines(
    Object.fromEntries(
      Object.entries(DEADLINE_COLUMNS).map(([key, column]) => [key, school?.[column] ?? null]),
    ),
  );
}

export async function schoolReminder(tx: TenantTransaction): Promise<PlanReminderSettings> {
  const [school] = await tx
    .select({ days: schools.planReminderDays, to: schools.planReminderTo })
    .from(schools);
  if (!school)
    return { reminderDays: DEFAULT_PLAN_REMINDER_DAYS, reminderTo: [...DEFAULT_PLAN_REMINDER_TO] };
  return {
    reminderDays: school.days,
    // Values the register does not know (a newer version wrote them) are left out.
    reminderTo: school.to.filter((r): r is PlanReminderRecipient =>
      (PLAN_REMINDER_RECIPIENTS as readonly string[]).includes(r),
    ),
  };
}

/**
 * The deadlines of a school year for some kinds of plan, met or not: who has a plan and where it
 * stands, never what it says. Students who left the school in the year are out.
 */
export async function deadlineRows(
  tx: TenantTransaction,
  year: typeof schoolYears.$inferSelect,
  kinds: readonly StudentPlanKind[],
  today: string,
): Promise<PlanDeadlineRow[]> {
  const deadlines = await schoolDeadlines(tx);
  // The latest enrollment of each student in the year, still in the school.
  const enrolled = await tx
    .select({
      studentId: students.id,
      givenName: students.givenName,
      familyName: students.familyName,
      classGroupId: classGroups.id,
      level: classGroups.level,
      section: classGroups.section,
      vocational: courses.vocational,
      endReason: enrollments.endReason,
    })
    .from(enrollments)
    .innerJoin(classGroups, eq(classGroups.id, enrollments.classGroupId))
    .innerJoin(students, eq(students.id, enrollments.studentId))
    .leftJoin(courses, eq(courses.id, classGroups.courseId))
    .where(eq(classGroups.schoolYearId, year.id))
    .orderBy(asc(enrollments.startsOn));
  const byStudent = new Map(enrolled.map((e) => [e.studentId, e]));
  for (const [studentId, e] of byStudent)
    if (e.endReason === 'transferred' || e.endReason === 'withdrawn') byStudent.delete(studentId);
  const studentIds = [...byStudent.keys()];
  if (studentIds.length === 0) return [];
  // A PEI or PDP is owed by who has one (this year or before) or, for the PEI, a GLO.
  const versions = await tx
    .select({ studentId: studentPlans.studentId, kind: studentPlans.kind })
    .from(studentPlans)
    .innerJoin(schoolYears, eq(schoolYears.id, studentPlans.schoolYearId))
    .where(
      and(inArray(studentPlans.studentId, studentIds), lte(schoolYears.startsOn, year.startsOn)),
    );
  const glos = await tx
    .select({ studentId: collegialBodies.studentId })
    .from(collegialBodies)
    .where(
      and(
        eq(collegialBodies.schoolYearId, year.id),
        inArray(collegialBodies.studentId, studentIds),
        isNull(collegialBodies.cancelledAt),
      ),
    );
  // A student owes a plan from a version, a GLO, or the need the office recorded (PLAN-3).
  const needs = await tx
    .select({ studentId: studentPlanNeeds.studentId, kind: studentPlanNeeds.kind })
    .from(studentPlanNeeds)
    .where(isNull(studentPlanNeeds.cancelledAt));
  const has = (studentId: string, kind: StudentPlanKind) =>
    versions.some((v) => v.studentId === studentId && v.kind === kind) ||
    needs.some((n) => n.studentId === studentId && n.kind === kind);
  const approvals = await tx
    .select({
      studentId: studentPlans.studentId,
      kind: studentPlans.kind,
      stage: studentPlanApprovals.stage,
      decidedOn: studentPlanApprovals.decidedOn,
    })
    .from(studentPlanApprovals)
    .innerJoin(studentPlans, eq(studentPlans.id, studentPlanApprovals.planId))
    .where(and(eq(studentPlans.schoolYearId, year.id), isNull(studentPlanApprovals.cancelledAt)));
  const rows: PlanDeadlineRow[] = [];
  for (const e of byStudent.values()) {
    const milestones = planMilestones({
      yearStartsOn: year.startsOn,
      deadlines,
      pei: has(e.studentId, 'pei') || glos.some((g) => g.studentId === e.studentId),
      pdp: has(e.studentId, 'pdp'),
      vocationalLevel: e.vocational ? e.level : null,
    });
    for (const m of milestones) {
      if (!kinds.includes(m.kind)) continue;
      const doneOn =
        approvals
          .filter((a) => a.studentId === e.studentId && a.kind === m.kind && a.stage === m.stage)
          .map((a) => a.decidedOn)
          .sort()[0] ?? null;
      rows.push({
        studentId: e.studentId,
        studentName: `${e.familyName} ${e.givenName}`,
        classGroupId: e.classGroupId,
        className: `${e.level}ª ${e.section}`,
        kind: m.kind,
        stage: m.stage,
        dueOn: m.dueOn,
        status: milestoneStatus(m.dueOn, doneOn, today),
        doneOn,
      });
    }
  }
  return rows.sort(
    (a, b) =>
      a.dueOn.localeCompare(b.dueOn) ||
      a.className.localeCompare(b.className) ||
      a.studentName.localeCompare(b.studentName),
  );
}

/**
 * The reminders of the deadlines coming (PLAN-6), in the caller's transaction: for each open
 * deadline within the days the school chose, a notification `plan_deadline` to the recipients
 * the school chose (the inclusion referent for PEI and PDP, the class coordinator, the PFI tutor
 * for the PFI, the principal), once per deadline. Never to the family, never the content. The
 * presidenza runs it on demand, the worker every day: the same use case.
 */
export async function queuePlanReminders(
  tx: TenantTransaction,
  schoolId: string,
  today: string,
  schoolYearId?: string,
): Promise<{ result: PlanRemindersResult; record: ActionRecord }> {
  const { reminderDays, reminderTo } = await schoolReminder(tx);
  const years = await tx
    .select()
    .from(schoolYears)
    .where(
      schoolYearId
        ? eq(schoolYears.id, schoolYearId)
        : and(lte(schoolYears.startsOn, today), gte(schoolYears.endsOn, today)),
    );
  const result: PlanRemindersResult = { deadlines: 0, queued: 0 };
  const record = (r: PlanRemindersResult): ActionRecord => ({
    action: 'student_plan.deadline_reminders',
    targetId: schoolId,
    details: { schoolYearIds: years.map((y) => y.id), reminderDays, ...r },
  });
  if (reminderDays === null || reminderTo.length === 0) return { result, record: record(result) };
  const referents = reminderTo.includes('inclusion_referent')
    ? await activeMembers(tx, 'inclusion_referent', today)
    : [];
  const principals = reminderTo.includes('principal')
    ? await activeMembers(tx, 'principal', today)
    : [];
  for (const year of years) {
    const due = (await deadlineRows(tx, year, ['pei', 'pdp', 'pfi'], today)).filter((r) =>
      reminderDue(r.dueOn, r.doneOn, today, reminderDays),
    );
    if (due.length === 0) continue;
    const sent = await tx
      .select({
        studentId: planDeadlineReminders.studentId,
        kind: planDeadlineReminders.kind,
        stage: planDeadlineReminders.stage,
        dueOn: planDeadlineReminders.dueOn,
      })
      .from(planDeadlineReminders)
      .where(
        and(
          eq(planDeadlineReminders.schoolYearId, year.id),
          inArray(planDeadlineReminders.dueOn, [...new Set(due.map((r) => r.dueOn))]),
        ),
      );
    const classIds = [...new Set(due.map((r) => r.classGroupId))];
    const coordinators = new Map(
      (
        await tx
          .select({ id: classGroups.id, coordinatorId: classGroups.coordinatorId })
          .from(classGroups)
          .where(inArray(classGroups.id, classIds))
      ).map((c) => [c.id, c.coordinatorId]),
    );
    const tutors = reminderTo.includes('pfi_tutor')
      ? await tx
          .select({ studentId: pfiTutors.studentId, teacherId: pfiTutors.teacherId })
          .from(pfiTutors)
          .where(and(eq(pfiTutors.schoolYearId, year.id), isNull(pfiTutors.cancelledAt)))
      : [];
    for (const row of due) {
      if (
        sent.some(
          (s) =>
            s.studentId === row.studentId &&
            s.kind === row.kind &&
            s.stage === row.stage &&
            s.dueOn === row.dueOn,
        )
      )
        continue;
      const userIds = reminderRecipientsFor(row.kind, reminderTo).flatMap((who) => {
        if (who === 'inclusion_referent') return referents;
        if (who === 'principal') return principals;
        if (who === 'pfi_tutor')
          return tutors.filter((t) => t.studentId === row.studentId).map((t) => t.teacherId);
        const coordinator = coordinators.get(row.classGroupId);
        return coordinator ? [coordinator] : [];
      });
      // Nobody to tell yet (no coordinator, no referent): tried again tomorrow.
      if (userIds.length === 0) continue;
      const id = newId('planDeadlineReminder');
      const [kept] = await tx
        .insert(planDeadlineReminders)
        .values({
          id,
          schoolId,
          studentId: row.studentId,
          schoolYearId: year.id,
          kind: row.kind,
          stage: row.stage,
          dueOn: row.dueOn,
        })
        // Another run (the worker beside the presidenza) got there first.
        .onConflictDoNothing()
        .returning({ id: planDeadlineReminders.id });
      if (!kept) continue;
      // Only where the person hears at once: a reminder in the evening digest could come late.
      const queued = await remind(
        tx,
        schoolId,
        { kind: 'plan_deadline', targetId: id, studentId: row.studentId, userIds },
        new Date(),
      );
      result.deadlines += 1;
      result.queued += queued;
    }
  }
  return { result, record: record(result) };
}

/** Who holds a role in the school today. */
async function activeMembers(
  tx: TenantTransaction,
  role: 'inclusion_referent' | 'principal',
  today: string,
): Promise<string[]> {
  const rows = await tx
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(
      and(
        eq(memberships.role, role),
        or(isNull(memberships.startsOn), lte(memberships.startsOn, today)),
        or(isNull(memberships.endsOn), gte(memberships.endsOn, today)),
      ),
    );
  return [...new Set(rows.map((r) => r.userId))];
}
