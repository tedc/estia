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
  enrollments,
  homeworkAssignments,
  lessons,
  studyGroupMembers,
  studyGroups,
  type TenantTransaction,
} from '@registro/db';
import {
  type AssessmentKind,
  type AssessmentLimits,
  type AssessmentPaperPolicy,
  checkAssessmentLoad,
  checkPaperRelease,
  DEFAULT_ASSESSMENT_LIMITS,
  DEFAULT_COUNTED_ASSESSMENT_KINDS,
  newId,
  paperReleaseFrom,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNotNull, isNull, lte, ne, or } from 'drizzle-orm';
import {
  mayAnnulOthersActs,
  requireAnyRole,
  requireClassReadAccess,
  requireClassRegisterAccess,
  requireClassRegisterWrite,
  teachingsOn,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden, notFound, unprocessable } from '../common/api-errors';
import { addDays } from '../common/dates';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { ASSESSMENTS, assessmentPaperPolicyOf, schoolOf } from '../school-settings/criteria';
import { paperReaderOf } from './papers';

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
      if (input.studyGroupId) await requireGroupOfClass(tx, input);
      return this.load(tx, input);
    });
  }

  plan(ctx: SchoolContext, input: PlanAssessment): Promise<CreatedResponse> {
    const id = newId('assessment');
    return this.actions.write(ctx, async (tx) => {
      await requireClassRegisterWrite(tx, ctx, input.classGroupId, input.date, input.subjectId);
      // One planner per class at a time, so two teachers cannot both take the last place.
      await tx
        .select({ id: classGroups.id })
        .from(classGroups)
        .where(eq(classGroups.id, input.classGroupId))
        .for('update');
      if (input.studyGroupId) await requireGroupOfClass(tx, input);
      const load = await this.load(tx, input);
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
        studyGroupId: input.studyGroupId ?? null,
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
          details: {
            classGroupId: input.classGroupId,
            date: input.date,
            ...(input.studyGroupId ? { studyGroupId: input.studyGroupId } : {}),
          },
        },
      };
    });
  }

  cancel(ctx: SchoolContext, assessmentId: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(assessments).where(eq(assessments.id, assessmentId));
      if (!row) throw notFound('assessment_not_found', 'Verifica inesistente.');
      if (row.teacherId !== ctx.userId && !(await mayAnnulOthersActs(tx, ctx))) {
        throw forbidden(
          'not_your_assessment',
          'Può annullare la verifica solo chi l’ha programmata, la presidenza o l’ufficio a cui la scuola lo permette.',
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

  /**
   * Shows the class the paper of the assessment (attachments of kind `assessment`, PRV-1): its
   * teacher or the presidenza, once, from the day the school allows (the day after, by default).
   * Until then students and families never see the files.
   */
  releasePapers(ctx: SchoolContext, assessmentId: string): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(assessments)
        .where(eq(assessments.id, assessmentId))
        .for('update');
      if (!row) throw notFound('assessment_not_found', 'Verifica inesistente.');
      const today = todayInItaly();
      const reader = await paperReaderOf(tx, ctx, row, today);
      if (reader !== 'author' && reader !== 'presidenza') {
        throw forbidden(
          'not_your_assessment',
          'Può mostrare la prova alla classe solo chi ha programmato la verifica o la presidenza.',
        );
      }
      const check = checkPaperRelease(
        {
          date: row.date,
          cancelled: row.cancelledAt !== null,
          released: row.papersReleasedAt !== null,
        },
        today,
        await assessmentPaperPolicyOf(tx),
      );
      if (!check.ok) {
        switch (check.reason) {
          case 'assessment_cancelled':
            throw unprocessable('assessment_cancelled', 'La verifica è stata annullata.');
          case 'already_released':
            throw unprocessable('papers_already_released', 'La prova è già visibile alla classe.');
          case 'release_disabled':
            throw unprocessable(
              'papers_release_disabled',
              'La scuola non mostra le prove delle verifiche alla classe.',
            );
          case 'too_early':
            throw unprocessable(
              'papers_too_early',
              `La prova si può mostrare alla classe dal ${italianDate(check.from ?? row.date)}.`,
            );
        }
      }
      await tx
        .update(assessments)
        .set({ papersReleasedAt: new Date(), papersReleasedBy: ctx.userId })
        .where(eq(assessments.id, assessmentId));
      return {
        result: { id: assessmentId },
        record: {
          action: 'assessment.release_papers',
          targetId: assessmentId,
          details: { classGroupId: row.classGroupId, date: row.date },
        },
      };
    });
  }

  /**
   * The limits with the new assessment: the school's limits and counted kinds, the class's other
   * assessments around the date, and who each group one is for (its members in the class).
   */
  private async load(tx: TenantTransaction, input: PlanAssessment): Promise<AssessmentCheck> {
    const school = await schoolOf(tx);
    const limits: AssessmentLimits & { countedKinds: readonly AssessmentKind[] } = {
      maxPerDay: school?.maxAssessmentsPerDay ?? DEFAULT_ASSESSMENT_LIMITS.maxPerDay,
      maxPerWeek: school?.maxAssessmentsPerWeek ?? null,
      countedKinds: school
        ? ASSESSMENTS.read(school).countedKinds
        : DEFAULT_COUNTED_ASSESSMENT_KINDS,
    };
    const { classGroupId, date } = input;
    // A week never spans more than 6 days around the date: read only that window.
    const planned = await tx
      .select({
        date: assessments.date,
        kind: assessments.kind,
        studyGroupId: assessments.studyGroupId,
      })
      .from(assessments)
      .where(
        and(
          eq(assessments.classGroupId, classGroupId),
          gte(assessments.date, addDays(date, -6)),
          lte(assessments.date, addDays(date, 6)),
          isNull(assessments.cancelledAt),
        ),
      );
    const groupIds = [
      ...new Set([
        ...planned.flatMap((p) => (p.studyGroupId ? [p.studyGroupId] : [])),
        ...(input.studyGroupId ? [input.studyGroupId] : []),
      ]),
    ];
    const members = await groupMembersInClass(tx, groupIds, classGroupId, date);
    const studentsOf = (groupId: string | null) => (groupId ? (members.get(groupId) ?? []) : null);
    const result = checkAssessmentLoad(
      date,
      planned.map((p) => ({ date: p.date, kind: p.kind, students: studentsOf(p.studyGroupId) })),
      limits,
      { kind: input.kind, students: studentsOf(input.studyGroupId ?? null) },
    );
    return { limits: { ...limits, countedKinds: [...limits.countedKinds] }, ...result };
  }
}

/**
 * A group assessment is for a study group with students of this class (a group may span several
 * classes: only the members of this class count here).
 */
async function requireGroupOfClass(tx: TenantTransaction, input: PlanAssessment): Promise<void> {
  const groupId = input.studyGroupId as string;
  const [group] = await tx
    .select({ id: studyGroups.id })
    .from(studyGroups)
    .where(eq(studyGroups.id, groupId));
  if (!group) throw notFound('study_group_not_found', 'Gruppo inesistente.');
  const members = await groupMembersInClass(tx, [groupId], input.classGroupId, input.date);
  if (!members.get(groupId)?.length) {
    throw unprocessable(
      'study_group_not_in_class',
      'Il gruppo non ha studenti di questa classe in quel giorno.',
    );
  }
}

/** The students of each group enrolled in the class on the date, by group. */
async function groupMembersInClass(
  tx: TenantTransaction,
  groupIds: readonly string[],
  classGroupId: string,
  date: string,
): Promise<Map<string, string[]>> {
  const members = new Map<string, string[]>();
  if (groupIds.length === 0) return members;
  const rows = await tx
    .select({ groupId: studyGroupMembers.studyGroupId, studentId: enrollments.studentId })
    .from(studyGroupMembers)
    .innerJoin(enrollments, eq(enrollments.id, studyGroupMembers.enrollmentId))
    .where(
      and(
        inArray(studyGroupMembers.studyGroupId, [...groupIds]),
        eq(enrollments.classGroupId, classGroupId),
        lte(enrollments.startsOn, date),
        or(isNull(enrollments.endsOn), gte(enrollments.endsOn, date)),
      ),
    );
  for (const row of rows)
    members.set(row.groupId, [...(members.get(row.groupId) ?? []), row.studentId]);
  return members;
}

function toAssessment(row: typeof assessments.$inferSelect, papers: AssessmentPaperPolicy) {
  return {
    id: row.id,
    classGroupId: row.classGroupId,
    subjectId: row.subjectId,
    teacherId: row.teacherId,
    date: row.date,
    kind: row.kind,
    description: row.description,
    studyGroupId: row.studyGroupId,
    papersReleasedAt: row.papersReleasedAt?.toISOString() ?? null,
    papersReleasableFrom: paperReleaseFrom(row.date, papers),
    cancellation: cancellationOf(row),
  };
}

/** 2026-11-10 → 10/11/2026, for the messages. */
function italianDate(date: string): string {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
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
  const papers = await assessmentPaperPolicyOf(tx);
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
    assessments: planned.map((row) => toAssessment(row, papers)),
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
