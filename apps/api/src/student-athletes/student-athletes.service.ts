import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  JustificationMotivesOffered,
  RecordStudentAthlete,
  StudentAthlete,
  StudentAthleteRow,
} from '@registro/contracts';
import {
  schoolYears,
  studentAthletes,
  studentPlanApprovals,
  studentPlanSignatures,
  studentPlans,
  students,
  type TenantTransaction,
  teachings,
  users,
} from '@registro/db';
import { isSportLevelOf, newId, sportMotivesOffered } from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
  ADMIN_ROLES,
  PRESIDENZA_ROLES,
  relationToStudent,
  requireAnyRole,
  STAFF_ROLES,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { studentAthleteOptionsOf } from '../school-settings/criteria';
import { enrollmentInYear } from '../student-plans/plan-queries';

/**
 * Student-athletes of high level (DM 279/2018): the presidenza recognises a student for a school
 * year with the discipline, the level (one of the school's list), the school tutor and the
 * external sport tutor (name and club, no account). The PFP itself is a plan of the student
 * (`student-plans`), written and approved by the class council and signed by the family.
 */
@Injectable()
export class StudentAthletesService {
  constructor(private readonly actions: SchoolActions) {}

  record(
    ctx: SchoolContext,
    studentId: string,
    input: RecordStudentAthlete,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    const id = newId('studentAthlete');
    return this.actions.write(ctx, async (tx) => {
      const enrollment = await enrollmentInYear(tx, studentId, input.schoolYearId);
      if (!enrollment)
        throw unprocessable('not_enrolled', 'Lo studente non ha una classe nell’anno.');
      const options = await studentAthleteOptionsOf(tx);
      if (!isSportLevelOf(input.level, options.sportLevels))
        throw badRequest('unknown_sport_level', 'Il livello non è tra quelli della scuola.');
      const [post] = await tx
        .select({ id: teachings.id })
        .from(teachings)
        .where(
          and(
            eq(teachings.teacherId, input.schoolTutorId),
            eq(teachings.classGroupId, enrollment.classGroupId),
          ),
        )
        .limit(1);
      if (!post) throw badRequest('tutor_not_class_teacher', 'Il tutor è un docente della classe.');
      const [current] = await tx
        .select({ id: studentAthletes.id })
        .from(studentAthletes)
        .where(
          and(
            eq(studentAthletes.studentId, studentId),
            eq(studentAthletes.schoolYearId, input.schoolYearId),
            isNull(studentAthletes.cancelledAt),
          ),
        );
      if (current)
        throw unprocessable(
          'athlete_exists',
          'Lo studente è già riconosciuto per l’anno: annulla il riconoscimento prima.',
        );
      await tx.insert(studentAthletes).values({
        id,
        schoolId: ctx.schoolId,
        studentId,
        schoolYearId: input.schoolYearId,
        discipline: input.discipline,
        level: input.level,
        federation: input.federation,
        schoolTutorId: input.schoolTutorId,
        sportTutorName: input.sportTutorName,
        sportClub: input.sportClub,
        recordedBy: ctx.userId,
      });
      // The names of the sport tutor and of the club stay out of the audit row.
      return {
        result: { id },
        record: {
          action: 'student_athlete.record',
          targetId: id,
          details: {
            studentId,
            schoolYearId: input.schoolYearId,
            schoolTutorId: input.schoolTutorId,
          },
        },
      };
    });
  }

  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(studentAthletes).where(eq(studentAthletes.id, id));
      if (!row) throw notFound('student_athlete_not_found', 'Riconoscimento inesistente.');
      if (row.cancelledAt) throw unprocessable('already_cancelled', 'Già annullato.');
      await tx
        .update(studentAthletes)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(studentAthletes.id, id));
      return {
        result: { id },
        record: {
          action: 'student_athlete.cancel',
          targetId: id,
          details: { reason: input.reason },
        },
      };
    });
  }

  /** The recognitions of a student, annulled ones included: whoever may see the student. */
  ofStudent(ctx: SchoolContext, studentId: string): Promise<StudentAthlete[]> {
    return this.actions.read(ctx, async (tx) => {
      await relationToStudent(tx, ctx, studentId, todayInItaly());
      const tutor = alias(users, 'tutor');
      const rows = await tx
        .select({ a: studentAthletes, tutorName: tutor.displayName })
        .from(studentAthletes)
        .innerJoin(tutor, eq(tutor.id, studentAthletes.schoolTutorId))
        .where(eq(studentAthletes.studentId, studentId))
        .orderBy(asc(studentAthletes.createdAt));
      return rows.map(({ a, tutorName }) => ({
        id: a.id,
        studentId: a.studentId,
        schoolYearId: a.schoolYearId,
        discipline: a.discipline,
        level: a.level,
        federation: a.federation,
        schoolTutorId: a.schoolTutorId,
        schoolTutorName: tutorName,
        sportTutorName: a.sportTutorName,
        sportClub: a.sportClub,
        recordedBy: a.recordedBy,
        recordedAt: a.createdAt.toISOString(),
        cancellation: cancellationOf(a),
      }));
    });
  }

  /**
   * The motives the justification form offers for the student on a date (today if none): the
   * school's options and a standing recognition for the school year of that date, the same rule
   * `POST justifications` checks for the date of the absence.
   */
  motivesOffered(
    ctx: SchoolContext,
    studentId: string,
    date?: string,
  ): Promise<JustificationMotivesOffered> {
    return this.actions.read(ctx, async (tx) => {
      await relationToStudent(tx, ctx, studentId, todayInItaly());
      const options = await studentAthleteOptionsOf(tx);
      const athlete = options.sportMotiveRequiresAthlete
        ? await isStudentAthleteOn(tx, studentId, date ?? todayInItaly())
        : false;
      return { motives: sportMotivesOffered({ athlete, options }) };
    });
  }

  /**
   * The student-athletes standing for a school year, with their class and where their PFP
   * stands: a school tutor's own (`mine`), or every one for the administration (`all`).
   */
  list(
    ctx: SchoolContext,
    schoolYearId: string,
    scope: 'mine' | 'all',
  ): Promise<StudentAthleteRow[]> {
    requireAnyRole(ctx, scope === 'all' ? ADMIN_ROLES : STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const tutor = alias(users, 'tutor');
      const rows = await tx
        .select({
          athleteId: studentAthletes.id,
          studentId: students.id,
          givenName: students.givenName,
          familyName: students.familyName,
          discipline: studentAthletes.discipline,
          level: studentAthletes.level,
          schoolTutorId: studentAthletes.schoolTutorId,
          schoolTutorName: tutor.displayName,
          sportTutorName: studentAthletes.sportTutorName,
          sportClub: studentAthletes.sportClub,
        })
        .from(studentAthletes)
        .innerJoin(students, eq(students.id, studentAthletes.studentId))
        .innerJoin(tutor, eq(tutor.id, studentAthletes.schoolTutorId))
        .where(
          and(
            eq(studentAthletes.schoolYearId, schoolYearId),
            isNull(studentAthletes.cancelledAt),
            scope === 'mine' ? eq(studentAthletes.schoolTutorId, ctx.userId) : undefined,
          ),
        )
        .orderBy(asc(students.familyName), asc(students.givenName));
      const status = await pfpStatuses(
        tx,
        schoolYearId,
        rows.map((r) => r.studentId),
      );
      const out: StudentAthleteRow[] = [];
      for (const row of rows) {
        const enrollment = await enrollmentInYear(tx, row.studentId, schoolYearId);
        out.push({
          ...row,
          classGroupId: enrollment?.classGroupId ?? null,
          className: enrollment ? `${enrollment.level}ª ${enrollment.section}` : null,
          pfpStatus: status.get(row.studentId) ?? 'none',
        });
      }
      return out;
    });
  }
}

/** Where the latest PFP version of the year stands, for each student: draft, approved, signed. */
async function pfpStatuses(
  tx: TenantTransaction,
  schoolYearId: string,
  studentIds: readonly string[],
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (studentIds.length === 0) return result;
  const versions = await tx
    .select({ id: studentPlans.id, studentId: studentPlans.studentId, v: studentPlans.version })
    .from(studentPlans)
    .where(
      and(
        eq(studentPlans.kind, 'pfp'),
        eq(studentPlans.schoolYearId, schoolYearId),
        inArray(studentPlans.studentId, [...studentIds]),
      ),
    );
  const latest = new Map<string, { id: string; v: number }>();
  for (const row of versions) {
    const current = latest.get(row.studentId);
    if (!current || row.v > current.v) latest.set(row.studentId, { id: row.id, v: row.v });
  }
  const planIds = [...latest.values()].map((p) => p.id);
  if (planIds.length === 0) return result;
  const approved = new Set(
    (
      await tx
        .select({ planId: studentPlanApprovals.planId })
        .from(studentPlanApprovals)
        .where(
          and(
            inArray(studentPlanApprovals.planId, planIds),
            isNull(studentPlanApprovals.cancelledAt),
          ),
        )
    ).map((r) => r.planId),
  );
  const signed = new Set(
    (
      await tx
        .select({ planId: studentPlanSignatures.planId })
        .from(studentPlanSignatures)
        .where(inArray(studentPlanSignatures.planId, planIds))
    ).map((r) => r.planId),
  );
  for (const [studentId, plan] of latest)
    result.set(
      studentId,
      approved.has(plan.id) ? (signed.has(plan.id) ? 'signed' : 'approved') : 'draft',
    );
  return result;
}

/** A standing recognition of the student for the school year that contains the date. */
export async function isStudentAthleteOn(
  tx: TenantTransaction,
  studentId: string,
  date: string,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: studentAthletes.id })
    .from(studentAthletes)
    .innerJoin(schoolYears, eq(schoolYears.id, studentAthletes.schoolYearId))
    .where(
      and(
        eq(studentAthletes.studentId, studentId),
        isNull(studentAthletes.cancelledAt),
        lte(schoolYears.startsOn, date),
        gte(schoolYears.endsOn, date),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** A standing recognition of the student for this school year (a PFP needs one). */
export async function isStudentAthleteIn(
  tx: TenantTransaction,
  studentId: string,
  schoolYearId: string,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: studentAthletes.id })
    .from(studentAthletes)
    .where(
      and(
        eq(studentAthletes.studentId, studentId),
        eq(studentAthletes.schoolYearId, schoolYearId),
        isNull(studentAthletes.cancelledAt),
      ),
    )
    .limit(1);
  return Boolean(row);
}
