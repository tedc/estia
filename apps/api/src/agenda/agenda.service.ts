import { Injectable } from '@nestjs/common';
import type {
  Agenda,
  AssessmentCheck,
  CancelRequest,
  CreatedResponse,
  PlanAssessment,
} from '@registro/contracts';
import {
  assessments,
  classGroups,
  homeworkAssignments,
  lessons,
  schools,
  type TenantTransaction,
} from '@registro/db';
import {
  type AssessmentLimits,
  checkAssessmentLoad,
  DEFAULT_ASSESSMENT_LIMITS,
  newId,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNotNull, isNull, lte, ne } from 'drizzle-orm';
import {
  isAdmin,
  requireAnyRole,
  requireClassReadAccess,
  requireClassRegisterAccess,
  teachingsOn,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden, notFound, unprocessable } from '../common/api-errors';
import { addDays } from '../common/dates';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

/**
 * The class agenda: planned assessments, checked against the school's limits before saving,
 * homework by due date (`homework_assignments`) and, for older lessons, the free-text homework
 * by the day it was given. Families of the class read it too.
 */
@Injectable()
export class AgendaService {
  constructor(private readonly actions: SchoolActions) {}

  agenda(ctx: SchoolContext, classGroupId: string, from: string, to: string): Promise<Agenda> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassReadAccess(tx, ctx, classGroupId, todayInItaly());
      return agendaOf(tx, [classGroupId], from, to);
    });
  }

  /**
   * The agenda of every class the teacher teaches today, in one answer: assessments and homework
   * of the classes, whoever set them (the limits are per class).
   */
  myAgenda(ctx: SchoolContext, from: string, to: string): Promise<Agenda> {
    return this.actions.read(ctx, async (tx) => {
      requireAnyRole(ctx, ['teacher', 'class_coordinator']);
      const posts = await teachingsOn(tx, ctx.userId, todayInItaly());
      return agendaOf(tx, [...new Set(posts.map((p) => p.classGroupId))], from, to);
    });
  }

  /** Would this assessment be refused? The same rule `plan` enforces, without saving. */
  check(ctx: SchoolContext, input: PlanAssessment): Promise<AssessmentCheck> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, input.classGroupId, input.date, input.subjectId);
      return this.load(tx, input.classGroupId, input.date);
    });
  }

  plan(ctx: SchoolContext, input: PlanAssessment): Promise<CreatedResponse> {
    const id = newId('assessment');
    return this.actions.write(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, input.classGroupId, input.date, input.subjectId);
      // One planner per class at a time, so two teachers cannot both take the last place.
      await tx
        .select({ id: classGroups.id })
        .from(classGroups)
        .where(eq(classGroups.id, input.classGroupId))
        .for('update');
      const load = await this.load(tx, input.classGroupId, input.date);
      if (!load.ok) {
        const conflict = load.conflicts[0];
        throw unprocessable(
          'assessment_limit_exceeded',
          conflict?.rule === 'per_week'
            ? `La classe avrebbe ${conflict.count} verifiche nella settimana: il limite della scuola è ${conflict.limit}.`
            : `La classe avrebbe ${conflict?.count} verifiche in quel giorno: il limite della scuola è ${conflict?.limit}.`,
        );
      }
      await tx.insert(assessments).values({
        id,
        schoolId: ctx.schoolId,
        classGroupId: input.classGroupId,
        subjectId: input.subjectId,
        teacherId: ctx.userId,
        date: input.date,
        kind: input.kind,
        description: input.description,
      });
      return {
        result: { id },
        record: {
          action: 'assessment.plan',
          targetId: id,
          details: { classGroupId: input.classGroupId, date: input.date },
        },
      };
    });
  }

  cancel(ctx: SchoolContext, assessmentId: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(assessments).where(eq(assessments.id, assessmentId));
      if (!row) throw notFound('assessment_not_found', 'Verifica inesistente.');
      if (!isAdmin(ctx) && row.teacherId !== ctx.userId) {
        throw forbidden(
          'not_your_assessment',
          'Può annullare la verifica solo chi l’ha programmata o la presidenza.',
        );
      }
      await tx
        .update(assessments)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(assessments.id, assessmentId));
      return {
        result: { id: assessmentId },
        record: { action: 'assessment.cancel', targetId: assessmentId, details: input },
      };
    });
  }

  private async load(
    tx: TenantTransaction,
    classGroupId: string,
    date: string,
  ): Promise<AssessmentCheck> {
    const [school] = await tx.select().from(schools);
    const limits: AssessmentLimits = {
      maxPerDay: school?.maxAssessmentsPerDay ?? DEFAULT_ASSESSMENT_LIMITS.maxPerDay,
      maxPerWeek: school?.maxAssessmentsPerWeek ?? null,
    };
    // A week never spans more than 6 days around the date: read only that window.
    const planned = await tx
      .select({ date: assessments.date })
      .from(assessments)
      .where(
        and(
          eq(assessments.classGroupId, classGroupId),
          gte(assessments.date, addDays(date, -6)),
          lte(assessments.date, addDays(date, 6)),
          isNull(assessments.cancelledAt),
        ),
      );
    return { limits, ...checkAssessmentLoad(date, planned, limits) };
  }
}

function toAssessment(row: typeof assessments.$inferSelect) {
  return {
    id: row.id,
    classGroupId: row.classGroupId,
    subjectId: row.subjectId,
    teacherId: row.teacherId,
    date: row.date,
    kind: row.kind,
    description: row.description,
    cancellation: cancellationOf(row),
  };
}

/** Assessments and homework of some classes between two dates (no access check: the caller's). */
async function agendaOf(
  tx: TenantTransaction,
  classGroupIds: string[],
  from: string,
  to: string,
): Promise<Agenda> {
  if (classGroupIds.length === 0)
    return { from, to, assessments: [], assignments: [], homework: [] };
  const planned = await tx
    .select()
    .from(assessments)
    .where(
      and(
        inArray(assessments.classGroupId, classGroupIds),
        gte(assessments.date, from),
        lte(assessments.date, to),
        isNull(assessments.cancelledAt),
      ),
    )
    .orderBy(asc(assessments.date), asc(assessments.createdAt));
  const homework = await tx
    .select()
    .from(lessons)
    .where(
      and(
        inArray(lessons.classGroupId, classGroupIds),
        gte(lessons.date, from),
        lte(lessons.date, to),
        isNull(lessons.cancelledAt),
        isNotNull(lessons.homework),
        ne(lessons.homework, ''),
      ),
    )
    .orderBy(asc(lessons.date), asc(lessons.slot));
  const due = await tx
    .select({ assignment: homeworkAssignments, lesson: lessons })
    .from(homeworkAssignments)
    .innerJoin(lessons, eq(lessons.id, homeworkAssignments.lessonId))
    .where(
      and(
        inArray(lessons.classGroupId, classGroupIds),
        gte(homeworkAssignments.dueOn, from),
        lte(homeworkAssignments.dueOn, to),
        isNull(homeworkAssignments.cancelledAt),
        isNull(lessons.cancelledAt),
      ),
    )
    .orderBy(asc(homeworkAssignments.dueOn), asc(lessons.date), asc(lessons.slot));
  return {
    from,
    to,
    assessments: planned.map(toAssessment),
    assignments: due.map(({ assignment, lesson }) => ({
      id: assignment.id,
      lessonId: lesson.id,
      classGroupId: lesson.classGroupId,
      subjectId: lesson.subjectId,
      assignedOn: lesson.date,
      dueOn: assignment.dueOn,
      text: assignment.text,
      assignedBy: assignment.assignedBy,
    })),
    homework: homework.map((l) => ({
      lessonId: l.id,
      classGroupId: l.classGroupId,
      subjectId: l.subjectId,
      date: l.date,
      slot: l.slot,
      homework: l.homework ?? '',
    })),
  };
}
