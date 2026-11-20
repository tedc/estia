import { Injectable } from '@nestjs/common';
import type {
  ClientAssessment,
  ClientGrading,
  ClientMe,
  ClientStudent,
  CreatedProposals,
  CreateGradeProposals,
} from '@registro/contracts';
import {
  apiClients,
  assessments,
  classGroups,
  clientGrants,
  enrollments,
  gradeProposals,
  schools,
  students,
  studyGroupMembers,
  subjects,
  type TenantTransaction,
  users,
} from '@registro/db';
import { newId, pointsToKeep } from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { notFound, unprocessable } from '../common/api-errors';
import { requireNotGraded } from '../grade-proposals/grade-proposals.service';
import { gradeScaleOf, parseGradeOrThrow } from '../register/register.service';
import { clientAccessOf } from '../school-settings/criteria';
import { ClientActions } from './client-actions';
import { type ClientContext, requireScope } from './client-token.guard';

const POINTS_MESSAGES = {
  points_without_max: 'Con i punti serve anche il punteggio massimo.',
  points_over_max: 'I punti superano il punteggio massimo.',
} as const;

/**
 * What an external tool may do with the teacher's access (PRV-2), and nothing else: read the
 * teacher's own assessments and their students (names only, no absences, notes, plans or
 * families), and send proposed grades. A proposal is not a grade: the teacher confirms it in the
 * register (`grade-proposals`).
 */
@Injectable()
export class ClientApiService {
  constructor(private readonly actions: ClientActions) {}

  /**
   * Who the tool works for, with any scope: the tool says «Collegato come …» and when the access
   * ends. Only the person's own name and the school's.
   */
  me(ctx: ClientContext): Promise<ClientMe> {
    return this.actions.act(ctx, async (tx) => {
      const [row] = await tx
        .select({
          displayName: users.displayName,
          clientName: apiClients.name,
          expiresAt: clientGrants.tokenExpiresAt,
        })
        .from(clientGrants)
        .innerJoin(apiClients, eq(apiClients.id, clientGrants.clientId))
        .innerJoin(users, eq(users.id, clientGrants.userId))
        .where(eq(clientGrants.id, ctx.grantId));
      const [school] = await tx.select({ name: schools.name }).from(schools);
      if (!row?.expiresAt || !school)
        throw notFound('client_grant_not_found', 'Accesso inesistente.');
      return {
        result: {
          displayName: row.displayName,
          schoolName: school.name,
          clientName: row.clientName,
          scopes: [...ctx.scopes],
          expiresAt: row.expiresAt.toISOString(),
        },
        record: { action: 'client.me', targetId: ctx.grantId },
      };
    });
  }

  /**
   * «Scollega» from the tool: its access ends now, as if the teacher revoked it from
   * «Strumenti collegati» (RFC 7009 in spirit). The token is useless from this call on.
   */
  disconnect(ctx: ClientContext): Promise<{ id: string }> {
    return this.actions.act(ctx, async (tx) => {
      await tx
        .update(clientGrants)
        .set({ revokedAt: new Date(), revokedBy: ctx.userId })
        .where(and(eq(clientGrants.id, ctx.grantId), isNull(clientGrants.revokedAt)));
      return {
        result: { id: ctx.grantId },
        record: { action: 'client_grant.disconnect', targetId: ctx.grantId },
      };
    });
  }

  /**
   * The school's choices a tool needs to propose grades (TOOL-4): the scale the register reads
   * them with and whether points are kept. No person's data.
   */
  grading(ctx: ClientContext): Promise<ClientGrading> {
    requireScope(ctx, 'grade_proposals.write');
    return this.actions.act(ctx, async (tx) => {
      const scale = await gradeScaleOf(tx);
      const options = await clientAccessOf(tx);
      return {
        result: { scale, keepPoints: options.keepPoints },
        record: { action: 'client.grading', targetId: null },
      };
    });
  }

  listAssessments(ctx: ClientContext, from?: string, to?: string): Promise<ClientAssessment[]> {
    requireScope(ctx, 'assessments.read');
    return this.actions.act(ctx, async (tx) => {
      const rows = await tx
        .select({
          a: assessments,
          level: classGroups.level,
          section: classGroups.section,
          subject: subjects.name,
        })
        .from(assessments)
        .innerJoin(classGroups, eq(classGroups.id, assessments.classGroupId))
        .innerJoin(subjects, eq(subjects.id, assessments.subjectId))
        .where(
          and(
            eq(assessments.teacherId, ctx.userId),
            isNull(assessments.cancelledAt),
            from ? gte(assessments.date, from) : undefined,
            to ? lte(assessments.date, to) : undefined,
          ),
        )
        .orderBy(asc(assessments.date));
      return {
        result: rows.map(({ a, level, section, subject }) => ({
          id: a.id,
          classGroupId: a.classGroupId,
          className: `${level}ª ${section}`,
          studyGroupId: a.studyGroupId,
          subjectId: a.subjectId,
          subjectName: subject,
          date: a.date,
          kind: a.kind,
          description: a.description,
        })),
        record: { action: 'client.assessments.list', targetId: null, details: { from, to } },
      };
    });
  }

  listStudents(ctx: ClientContext, assessmentId: string): Promise<ClientStudent[]> {
    requireScope(ctx, 'assessments.read');
    return this.actions.act(ctx, async (tx) => {
      const assessment = await ownAssessment(tx, ctx, assessmentId);
      const rows = await studentsOf(tx, assessment);
      return {
        result: rows,
        record: { action: 'client.assessment_students.list', targetId: assessmentId },
      };
    });
  }

  /**
   * One proposal per student of the assessment; a new one replaces the one still waiting. The
   * grade is read with the school's scale now, so the tool learns at once what is wrong; the
   * points are kept only if the school keeps them.
   */
  propose(
    ctx: ClientContext,
    assessmentId: string,
    input: CreateGradeProposals,
  ): Promise<CreatedProposals> {
    requireScope(ctx, 'grade_proposals.write');
    return this.actions.act(ctx, async (tx) => {
      const assessment = await ownAssessment(tx, ctx, assessmentId);
      const enrolled = new Set((await studentsOf(tx, assessment)).map((s) => s.id));
      const scale = await gradeScaleOf(tx);
      const options = await clientAccessOf(tx);
      const rows = input.proposals.map((p) => {
        if (!enrolled.has(p.studentId))
          throw unprocessable(
            'student_not_in_assessment',
            'Uno degli studenti non è della classe (o del gruppo) di questa verifica.',
          );
        const grade = parseGradeOrThrow(p.written, scale);
        const points = pointsToKeep(p, options);
        if (!points.ok) throw unprocessable(points.reason, POINTS_MESSAGES[points.reason]);
        return {
          id: newId('gradeProposal'),
          schoolId: ctx.schoolId,
          assessmentId,
          studentId: p.studentId,
          grantId: ctx.grantId,
          proposedBy: ctx.userId,
          written: grade.written,
          value: grade.value.toFixed(2),
          comment: p.comment || null,
          points: points.points?.toFixed(2) ?? null,
          maxPoints: points.maxPoints?.toFixed(2) ?? null,
        };
      });
      // A student whose confirmed grade still stands gets no second one from the tool.
      for (const row of rows) await requireNotGraded(tx, row);
      // The proposals still waiting for these students are replaced, never overwritten.
      await tx
        .update(gradeProposals)
        .set({
          cancelledAt: new Date(),
          cancelledBy: ctx.userId,
          cancellationReason: 'Sostituita da una nuova proposta dello strumento.',
        })
        .where(
          and(
            eq(gradeProposals.assessmentId, assessmentId),
            inArray(
              gradeProposals.studentId,
              rows.map((r) => r.studentId),
            ),
            isNull(gradeProposals.confirmedAt),
            isNull(gradeProposals.cancelledAt),
          ),
        );
      await tx.insert(gradeProposals).values(rows);
      const ids = rows.map((r) => r.id);
      return {
        result: { ids },
        // Neither grades nor points in the trace: who proposed how many, for which assessment.
        record: {
          action: 'client.grade_proposals.create',
          targetId: assessmentId,
          details: { count: ids.length },
        },
      };
    });
  }
}

/** One of the teacher's own assessments, still standing. */
async function ownAssessment(tx: TenantTransaction, ctx: ClientContext, id: string) {
  const [assessment] = await tx.select().from(assessments).where(eq(assessments.id, id));
  if (!assessment || assessment.teacherId !== ctx.userId || assessment.cancelledAt)
    throw notFound('assessment_not_found', 'Verifica inesistente o non tua.');
  return assessment;
}

/** The students of the class on the day of the assessment (of its group, for a group one). */
async function studentsOf(
  tx: TenantTransaction,
  assessment: typeof assessments.$inferSelect,
): Promise<ClientStudent[]> {
  const enrolledThatDay = and(
    eq(enrollments.classGroupId, assessment.classGroupId),
    lte(enrollments.startsOn, assessment.date),
    or(isNull(enrollments.endsOn), gte(enrollments.endsOn, assessment.date)),
  );
  const base = tx
    .select({ id: students.id, givenName: students.givenName, familyName: students.familyName })
    .from(enrollments)
    .innerJoin(students, eq(students.id, enrollments.studentId));
  const rows = assessment.studyGroupId
    ? await base
        .innerJoin(
          studyGroupMembers,
          and(
            eq(studyGroupMembers.enrollmentId, enrollments.id),
            eq(studyGroupMembers.studyGroupId, assessment.studyGroupId),
          ),
        )
        .where(enrolledThatDay)
        .orderBy(asc(students.familyName), asc(students.givenName))
    : await base.where(enrolledThatDay).orderBy(asc(students.familyName), asc(students.givenName));
  return rows;
}
