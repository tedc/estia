import { Injectable } from '@nestjs/common';
import {
  type CloseScrutiny,
  type CreatedResponse,
  FINAL_GRADE_SCALE,
  type OpenScrutiny,
  type RecomputeScrutinyResult,
  type Scrutiny,
  type ScrutinySummary,
  type SetBehaviour,
  type SetReligionJudgement,
  type SetScrutinyGrade,
} from '@registro/contracts';
import {
  classGroups,
  enrollments,
  grades,
  periods,
  religionChoices,
  schools,
  scrutinies,
  scrutinyGrades,
  scrutinyStudents,
  students,
  studyGroupMembers,
  studyGroups,
  subjects,
  type TenantTransaction,
  teachings,
} from '@registro/db';
import {
  creditFor,
  judgementInScale,
  newId,
  proposeGrade,
  type ReligionJudgementKind,
  recomputeProposal,
  religionJudgementKind,
  scrutinyAverage,
  weightedAverage,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, notInArray, or } from 'drizzle-orm';
import {
  hasAnyRole,
  mayOverrideRegister,
  requireClassRegisterAccess,
  requireClassRegisterWrite,
  requireCouncilChair,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';
import { religionJudgementScaleOf, SCRUTINY, schoolOf } from '../school-settings/criteria';
import { lateWithdrawals } from '../students/withdrawals';

// Not graded with a number in the scrutinio (IRC) or not a subject of their own (sostegno).
const UNGRADED_TEACHINGS = ['religion', 'support'] as const;

/**
 * Scrutini: proposals computed from the period's grades, edited by the subject teachers while
 * open; behaviour decided by the council; at closing, final averages and school credits are
 * computed and the scrutinio is frozen by the database.
 */
@Injectable()
export class ScrutinyService {
  constructor(private readonly actions: SchoolActions) {}

  open(ctx: SchoolContext, input: OpenScrutiny): Promise<CreatedResponse> {
    const id = newId('scrutiny');
    return this.actions.write(ctx, async (tx) => {
      await requireCouncilChair(tx, ctx, input.classGroupId);
      const [period] = await tx.select().from(periods).where(eq(periods.id, input.periodId));
      const [classGroup] = await tx
        .select()
        .from(classGroups)
        .where(eq(classGroups.id, input.classGroupId));
      if (!period) throw notFound('period_not_found', 'Periodo inesistente.');
      if (!classGroup) throw notFound('class_not_found', 'Classe inesistente.');
      if (period.schoolYearId !== classGroup.schoolYearId)
        throw badRequest('period_not_of_class_year', 'Il periodo non è dell’anno della classe.');
      const yearPeriods = await tx
        .select({ ordinal: periods.ordinal })
        .from(periods)
        .where(eq(periods.schoolYearId, period.schoolYearId));
      const isFinal = period.ordinal === Math.max(...yearPeriods.map((p) => p.ordinal));

      const enrolled = await tx
        .select({ studentId: enrollments.studentId })
        .from(enrollments)
        .where(
          and(
            eq(enrollments.classGroupId, classGroup.id),
            lte(enrollments.startsOn, period.endsOn),
            or(isNull(enrollments.endsOn), gte(enrollments.endsOn, period.endsOn)),
          ),
        );
      // A student who withdrew after 15 March stays in the final scrutinio (SEG-3).
      const late = isFinal ? [...(await lateWithdrawals(tx, classGroup.id)).keys()] : [];
      const studentIds = [...new Set([...enrolled.map((e) => e.studentId), ...late])];
      if (studentIds.length === 0)
        throw unprocessable('no_students', 'Nessuno studente iscritto alla fine del periodo.');
      const alternativeGroups = tx
        .select({ id: studyGroups.id })
        .from(studyGroups)
        .where(eq(studyGroups.kind, 'religion_alternative'));
      const posts = await tx
        .select({ subjectId: teachings.subjectId })
        .from(teachings)
        .where(
          and(
            eq(teachings.classGroupId, classGroup.id),
            notInArray(teachings.kind, [...UNGRADED_TEACHINGS]),
            // The alternative activity gets a judgement like IRC, not a grade (SCR-2).
            or(
              isNull(teachings.studyGroupId),
              notInArray(teachings.studyGroupId, alternativeGroups),
            ),
            or(isNull(teachings.startsOn), lte(teachings.startsOn, period.endsOn)),
            or(isNull(teachings.endsOn), gte(teachings.endsOn, period.startsOn)),
          ),
        );
      const subjectIds = [...new Set(posts.map((p) => p.subjectId))];

      const [school] = await tx.select().from(schools);
      const threshold = Number(school?.gradeProposalThreshold ?? 0.5);
      const averageOf = await periodAverages(tx, period, studentIds, subjectIds);

      await tx.insert(scrutinies).values({
        id,
        schoolId: ctx.schoolId,
        periodId: period.id,
        classGroupId: classGroup.id,
        isFinal,
        openedBy: ctx.userId,
      });
      await tx
        .insert(scrutinyStudents)
        .values(
          studentIds.map((studentId) => ({ schoolId: ctx.schoolId, scrutinyId: id, studentId })),
        );
      const proposals = studentIds.flatMap((studentId) =>
        subjectIds.map((subjectId) => {
          const average = averageOf(studentId, subjectId);
          return {
            schoolId: ctx.schoolId,
            scrutinyId: id,
            studentId,
            subjectId,
            average: average === null ? null : average.toFixed(2),
            proposedGrade: proposeGrade(average, threshold),
          };
        }),
      );
      if (proposals.length) await tx.insert(scrutinyGrades).values(proposals);
      return {
        result: { id },
        record: {
          action: 'scrutiny.open',
          targetId: id,
          details: { periodId: period.id, classGroupId: classGroup.id, isFinal },
        },
      };
    });
  }

  list(ctx: SchoolContext, classGroupId: string): Promise<ScrutinySummary[]> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, classGroupId, todayInItaly());
      const rows = await tx
        .select()
        .from(scrutinies)
        .where(eq(scrutinies.classGroupId, classGroupId))
        .orderBy(asc(scrutinies.createdAt));
      return rows.map(toSummary);
    });
  }

  get(ctx: SchoolContext, id: string): Promise<Scrutiny> {
    return this.actions.read(ctx, async (tx) => {
      const scrutiny = await this.find(tx, id);
      await requireClassRegisterAccess(tx, ctx, scrutiny.classGroupId, todayInItaly());
      const people = await tx
        .select({
          row: scrutinyStudents,
          givenName: students.givenName,
          familyName: students.familyName,
        })
        .from(scrutinyStudents)
        .innerJoin(students, eq(students.id, scrutinyStudents.studentId))
        .where(eq(scrutinyStudents.scrutinyId, id))
        .orderBy(asc(students.familyName), asc(students.givenName));
      const proposals = await tx
        .select()
        .from(scrutinyGrades)
        .where(eq(scrutinyGrades.scrutinyId, id));
      const choices = await this.religionKinds(
        tx,
        scrutiny.classGroupId,
        people.map((p) => p.row.studentId),
      );
      const subjectIds = [...new Set(proposals.map((p) => p.subjectId))];
      const subjectRows = subjectIds.length
        ? await tx
            .select({ id: subjects.id, name: subjects.name })
            .from(subjects)
            .where(inArray(subjects.id, subjectIds))
            .orderBy(asc(subjects.name))
        : [];
      return {
        ...toSummary(scrutiny),
        closedBy: scrutiny.closedBy,
        gradeScale: { ...FINAL_GRADE_SCALE },
        subjects: subjectRows,
        students: people.map(({ row, givenName, familyName }) => ({
          studentId: row.studentId,
          givenName,
          familyName,
          behaviourGrade: row.behaviourGrade,
          finalAverage: row.finalAverage === null ? null : Number(row.finalAverage),
          credit: row.credit,
          outcome: row.outcome,
          outcomeMotivation: row.outcomeMotivation,
          religion: religionOf(row, choices.get(row.studentId) ?? null, Boolean(scrutiny.closedAt)),
          grades: proposals
            .filter((p) => p.studentId === row.studentId)
            .map((p) => ({
              subjectId: p.subjectId,
              average: p.average === null ? null : Number(p.average),
              proposedGrade: p.proposedGrade,
              updatedBy: p.updatedBy,
              updatedAt: p.updatedAt?.toISOString() ?? null,
              recomputedAt: p.recomputedAt?.toISOString() ?? null,
            })),
        })),
      };
    });
  }

  /**
   * The council chair recalculates the proposals from the period's grades as they are now (SCR-1):
   * the averages follow the grades recorded or cancelled since the opening; a proposal a teacher
   * changed by hand stays, unless the school chose to replace it. Refused once closed.
   */
  recompute(ctx: SchoolContext, id: string): Promise<RecomputeScrutinyResult> {
    return this.actions.write(ctx, async (tx) => {
      const [locked] = await tx
        .select()
        .from(scrutinies)
        .where(eq(scrutinies.id, id))
        .for('update');
      if (!locked) throw notFound('scrutiny_not_found', 'Scrutinio inesistente.');
      if (locked.closedAt) throw unprocessable('scrutiny_closed', 'Lo scrutinio è chiuso.');
      await requireCouncilChair(tx, ctx, locked.classGroupId);
      const [period] = await tx.select().from(periods).where(eq(periods.id, locked.periodId));
      if (!period) throw notFound('period_not_found', 'Periodo inesistente.');
      const school = await schoolOf(tx);
      const settings = school ? SCRUTINY.read(school) : undefined;
      const rules = {
        threshold: settings?.gradeProposalThreshold ?? 0.5,
        keepChangedByHand: settings?.recomputeKeepsEdited ?? true,
      };
      // Lock the proposal rows: a teacher's setGrade on the same row waits for the recalculation,
      // or commits first and is read here, so a proposal written by hand is never overwritten
      // from a stale snapshot nor left attributed to the teacher.
      const rows = await tx
        .select()
        .from(scrutinyGrades)
        .where(eq(scrutinyGrades.scrutinyId, id))
        .for('update');
      const averageOf = await periodAverages(
        tx,
        period,
        [...new Set(rows.map((r) => r.studentId))],
        [...new Set(rows.map((r) => r.subjectId))],
      );
      const now = new Date();
      const changes: {
        studentId: string;
        subjectId: string;
        average: { from: number | null; to: number | null };
        proposedGrade: { from: number | null; to: number | null };
      }[] = [];
      let keptByHand = 0;
      for (const row of rows) {
        const stored = {
          average: row.average === null ? null : Number(row.average),
          proposedGrade: row.proposedGrade,
          changedByHand: row.updatedBy !== null,
        };
        const next = recomputeProposal(stored, averageOf(row.studentId, row.subjectId), rules);
        if (!next) continue;
        if (stored.changedByHand && !next.resetsHand) keptByHand++;
        changes.push({
          studentId: row.studentId,
          subjectId: row.subjectId,
          average: { from: stored.average, to: next.average },
          proposedGrade: { from: stored.proposedGrade, to: next.proposedGrade },
        });
        await tx
          .update(scrutinyGrades)
          .set({
            average: next.average === null ? null : next.average.toFixed(2),
            proposedGrade: next.proposedGrade,
            // Replaced by the computed proposal: it is no longer the teacher's.
            ...(next.resetsHand ? { updatedBy: null, updatedAt: null } : {}),
          })
          .where(
            and(
              eq(scrutinyGrades.scrutinyId, id),
              eq(scrutinyGrades.studentId, row.studentId),
              eq(scrutinyGrades.subjectId, row.subjectId),
            ),
          );
      }
      if (rows.length)
        await tx
          .update(scrutinyGrades)
          .set({ recomputedAt: now })
          .where(eq(scrutinyGrades.scrutinyId, id));
      return {
        result: { id, changed: changes.length, keptByHand },
        record: {
          action: 'scrutiny.recompute',
          targetId: id,
          details: { keepChangedByHand: rules.keepChangedByHand, changes },
        },
      };
    });
  }

  /** The subject teacher confirms or changes the proposal while the scrutinio is open. */
  setGrade(ctx: SchoolContext, id: string, input: SetScrutinyGrade): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const scrutiny = await this.openOne(tx, id);
      await requireClassRegisterWrite(
        tx,
        ctx,
        scrutiny.classGroupId,
        todayInItaly(),
        input.subjectId,
      );
      const where = and(
        eq(scrutinyGrades.scrutinyId, id),
        eq(scrutinyGrades.studentId, input.studentId),
        eq(scrutinyGrades.subjectId, input.subjectId),
      );
      const [current] = await tx.select().from(scrutinyGrades).where(where);
      if (!current)
        throw notFound(
          'scrutiny_grade_not_found',
          'Studente o materia non presenti nello scrutinio.',
        );
      await tx
        .update(scrutinyGrades)
        .set({ proposedGrade: input.grade, updatedBy: ctx.userId, updatedAt: new Date() })
        .where(where);
      return {
        result: { id },
        record: {
          action: 'scrutiny.grade',
          targetId: id,
          details: { ...input, previous: current.proposedGrade },
        },
      };
    });
  }

  /**
   * The judgement of Catholic religion, by the religion teacher of the class, or of the alternative
   * activity, by the teacher of the student's alternative group (DPR 122/2009, art. 2, c. 4-5): a
   * voice of the school's scale, outside the grades and the average. Nobody else gets one.
   */
  setReligionJudgement(
    ctx: SchoolContext,
    id: string,
    input: SetReligionJudgement,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const scrutiny = await this.openOne(tx, id);
      // Who may act on the class first: an outsider must not learn from the error who is in the
      // scrutinio or who attends IRC (special-category data, GDPR art. 9).
      await requireClassRegisterAccess(tx, ctx, scrutiny.classGroupId, todayInItaly());
      const where = and(
        eq(scrutinyStudents.scrutinyId, id),
        eq(scrutinyStudents.studentId, input.studentId),
      );
      const [current] = await tx.select().from(scrutinyStudents).where(where);
      if (!current)
        throw notFound('scrutiny_student_not_found', 'Studente non presente nello scrutinio.');
      const kind =
        (await this.religionKinds(tx, scrutiny.classGroupId, [input.studentId])).get(
          input.studentId,
        ) ?? null;
      if (!kind)
        throw unprocessable(
          'religion_judgement_not_applicable',
          'Lo studente non si avvale né della religione cattolica né dell’attività alternativa: nessun giudizio.',
        );
      await this.requireReligionTeacher(tx, ctx, scrutiny.classGroupId, input.studentId, kind);
      const scale = await religionJudgementScaleOf(tx);
      const judgement = judgementInScale(scale, input.judgement);
      if (!judgement)
        throw badRequest(
          'judgement_not_in_scale',
          `Il giudizio è uno di questi: ${scale.join(', ')}.`,
        );
      await tx
        .update(scrutinyStudents)
        .set({
          religionKind: kind,
          religionJudgement: judgement,
          updatedBy: ctx.userId,
          updatedAt: new Date(),
        })
        .where(where);
      return {
        result: { id },
        record: {
          action: 'scrutiny.religion_judgement',
          targetId: id,
          details: {
            studentId: input.studentId,
            kind,
            judgement,
            previous: current.religionJudgement,
          },
        },
      };
    });
  }

  /** The behaviour grade is decided by the class council (recorded by who chairs it). */
  setBehaviour(ctx: SchoolContext, id: string, input: SetBehaviour): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const scrutiny = await this.openOne(tx, id);
      await requireCouncilChair(tx, ctx, scrutiny.classGroupId);
      const where = and(
        eq(scrutinyStudents.scrutinyId, id),
        eq(scrutinyStudents.studentId, input.studentId),
      );
      const [current] = await tx.select().from(scrutinyStudents).where(where);
      if (!current)
        throw notFound('scrutiny_student_not_found', 'Studente non presente nello scrutinio.');
      await tx
        .update(scrutinyStudents)
        .set({ behaviourGrade: input.grade, updatedBy: ctx.userId, updatedAt: new Date() })
        .where(where);
      return {
        result: { id },
        record: {
          action: 'scrutiny.behaviour',
          targetId: id,
          details: { ...input, previous: current.behaviourGrade },
        },
      };
    });
  }

  /**
   * Closing: every grade and behaviour must be there; final averages (behaviour included) and, in
   * the final scrutinio of years 3–5, the credit from D.Lgs. 62/2017 Allegato A. Then frozen.
   */
  close(ctx: SchoolContext, id: string, input: CloseScrutiny): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [locked] = await tx
        .select()
        .from(scrutinies)
        .where(eq(scrutinies.id, id))
        .for('update');
      if (!locked) throw notFound('scrutiny_not_found', 'Scrutinio inesistente.');
      if (locked.closedAt) throw unprocessable('scrutiny_closed', 'Lo scrutinio è chiuso.');
      await requireCouncilChair(tx, ctx, locked.classGroupId);
      const [classGroup] = await tx
        .select()
        .from(classGroups)
        .where(eq(classGroups.id, locked.classGroupId));
      const people = await tx
        .select()
        .from(scrutinyStudents)
        .where(eq(scrutinyStudents.scrutinyId, id));
      const proposals = await tx
        .select()
        .from(scrutinyGrades)
        .where(eq(scrutinyGrades.scrutinyId, id));
      const upper = new Set(input.upperBandStudentIds);
      if ([...upper].some((s) => !people.some((p) => p.studentId === s)))
        throw badRequest('student_not_in_scrutiny', 'Uno studente indicato non è nello scrutinio.');
      // Excluded from the scrutinio for a year not valid: no grades, no average, no credit.
      const excluded = new Set(
        locked.isFinal
          ? people.filter((p) => p.outcome === 'year_not_valid').map((p) => p.studentId)
          : [],
      );
      if (
        proposals.some((p) => p.proposedGrade === null && !excluded.has(p.studentId)) ||
        people.some((p) => p.behaviourGrade === null && !excluded.has(p.studentId))
      )
        throw unprocessable(
          'scrutiny_incomplete',
          'Mancano voti o il voto di comportamento: completa prima di chiudere.',
        );
      if (locked.isFinal && people.some((p) => p.outcome === null))
        throw unprocessable('outcome_missing', 'Manca l’esito di uno o più studenti.');

      const credits: Record<string, number | null> = {};
      for (const person of people) {
        if (excluded.has(person.studentId)) {
          credits[person.studentId] = null;
          continue;
        }
        const behaviour = person.behaviourGrade as number;
        const average = scrutinyAverage([
          ...proposals
            .filter((p) => p.studentId === person.studentId)
            .map((p) => p.proposedGrade as number),
          behaviour,
        ]) as number;
        let credit: number | null = null;
        // The credit goes to the admitted; a suspended judgement gets it in September.
        if (locked.isFinal && person.outcome === 'admitted') {
          const decision = creditFor({
            level: classGroup?.level ?? 0,
            average,
            behaviourGrade: behaviour,
            upper: upper.has(person.studentId),
          });
          if (!decision.ok)
            throw unprocessable(
              'credit_upper_band_not_allowed',
              'Il massimo della fascia richiede almeno 9 in comportamento.',
            );
          credit = decision.credit;
        }
        credits[person.studentId] = credit;
        await tx
          .update(scrutinyStudents)
          .set({
            finalAverage: average.toFixed(2),
            credit,
            updatedBy: ctx.userId,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(scrutinyStudents.scrutinyId, id),
              eq(scrutinyStudents.studentId, person.studentId),
            ),
          );
      }
      await tx
        .update(scrutinies)
        .set({ closedAt: new Date(), closedBy: ctx.userId })
        .where(eq(scrutinies.id, id));
      return {
        result: { id },
        record: { action: 'scrutiny.close', targetId: id, details: { credits } },
      };
    });
  }

  /** Which judgement each student gets, from the standing choice about IRC of the class's year. */
  private async religionKinds(
    tx: TenantTransaction,
    classGroupId: string,
    studentIds: readonly string[],
  ): Promise<Map<string, ReligionJudgementKind>> {
    const kinds = new Map<string, ReligionJudgementKind>();
    if (studentIds.length === 0) return kinds;
    const rows = await tx
      .select({ studentId: religionChoices.studentId, choice: religionChoices.choice })
      .from(religionChoices)
      .innerJoin(classGroups, eq(classGroups.schoolYearId, religionChoices.schoolYearId))
      .where(
        and(
          eq(classGroups.id, classGroupId),
          inArray(religionChoices.studentId, [...studentIds]),
          isNull(religionChoices.cancelledAt),
        ),
      );
    for (const row of rows) {
      const kind = religionJudgementKind(row.choice);
      if (kind) kinds.set(row.studentId, kind);
    }
    return kinds;
  }

  /**
   * IRC: a religion teaching post of the class. The alternative activity: a teaching post of the
   * class on an alternative group the student belongs to. The presidenza may always write; the
   * secretariat does not judge (SEC-7).
   */
  private async requireReligionTeacher(
    tx: TenantTransaction,
    ctx: SchoolContext,
    classGroupId: string,
    studentId: string,
    kind: ReligionJudgementKind,
  ): Promise<void> {
    if (mayOverrideRegister(ctx)) return;
    const date = todayInItaly();
    const valid = and(
      eq(teachings.teacherId, ctx.userId),
      eq(teachings.classGroupId, classGroupId),
      or(isNull(teachings.startsOn), lte(teachings.startsOn, date)),
      or(isNull(teachings.endsOn), gte(teachings.endsOn, date)),
    );
    const posts = !hasAnyRole(ctx, ['teacher', 'class_coordinator'])
      ? []
      : kind === 'catholic_religion'
        ? await tx
            .select({ id: teachings.id })
            .from(teachings)
            .where(and(valid, eq(teachings.kind, 'religion')))
            .limit(1)
        : await tx
            .select({ id: teachings.id })
            .from(teachings)
            .innerJoin(studyGroups, eq(studyGroups.id, teachings.studyGroupId))
            .innerJoin(studyGroupMembers, eq(studyGroupMembers.studyGroupId, studyGroups.id))
            .innerJoin(enrollments, eq(enrollments.id, studyGroupMembers.enrollmentId))
            .where(
              and(
                valid,
                eq(studyGroups.kind, 'religion_alternative'),
                eq(enrollments.studentId, studentId),
              ),
            )
            .limit(1);
    if (posts.length > 0) return;
    throw forbidden(
      'not_your_class',
      kind === 'catholic_religion'
        ? 'Il giudizio di religione lo scrive il docente di religione della classe.'
        : 'Il giudizio dell’attività alternativa lo scrive il docente del gruppo dello studente.',
    );
  }

  private async find(tx: TenantTransaction, id: string) {
    const [scrutiny] = await tx.select().from(scrutinies).where(eq(scrutinies.id, id));
    if (!scrutiny) throw notFound('scrutiny_not_found', 'Scrutinio inesistente.');
    return scrutiny;
  }

  private async openOne(tx: TenantTransaction, id: string) {
    const scrutiny = await this.find(tx, id);
    if (scrutiny.closedAt) throw unprocessable('scrutiny_closed', 'Lo scrutinio è chiuso.');
    return scrutiny;
  }
}

/**
 * The weighted average of each student in each subject over the period, from the grades not
 * cancelled: the source of the proposals, at the opening and at every recalculation.
 */
async function periodAverages(
  tx: TenantTransaction,
  period: { startsOn: string; endsOn: string },
  studentIds: readonly string[],
  subjectIds: readonly string[],
): Promise<(studentId: string, subjectId: string) => number | null> {
  const rows =
    studentIds.length && subjectIds.length
      ? await tx
          .select({
            studentId: grades.studentId,
            subjectId: grades.subjectId,
            value: grades.value,
            weight: grades.weight,
          })
          .from(grades)
          .where(
            and(
              inArray(grades.studentId, [...studentIds]),
              inArray(grades.subjectId, [...subjectIds]),
              gte(grades.date, period.startsOn),
              lte(grades.date, period.endsOn),
              isNull(grades.cancelledAt),
            ),
          )
      : [];
  return (studentId, subjectId) =>
    weightedAverage(
      rows
        .filter((g) => g.studentId === studentId && g.subjectId === subjectId)
        .map((g) => ({ value: Number(g.value), weight: Number(g.weight) })),
    );
}

/**
 * The judgement as written (frozen at closing), or what the student's choice of the year calls
 * for while the scrutinio is open: a changed choice drops a judgement of the other kind.
 */
function religionOf(
  row: typeof scrutinyStudents.$inferSelect,
  current: ReligionJudgementKind | null,
  closed: boolean,
): Scrutiny['students'][number]['religion'] {
  const written = row.religionKind as ReligionJudgementKind | null;
  if (written && (closed || written === current))
    return { kind: written, judgement: row.religionJudgement };
  return current ? { kind: current, judgement: null } : null;
}

function toSummary(row: typeof scrutinies.$inferSelect): ScrutinySummary {
  return {
    id: row.id,
    periodId: row.periodId,
    classGroupId: row.classGroupId,
    isFinal: row.isFinal,
    closedAt: row.closedAt?.toISOString() ?? null,
  };
}
