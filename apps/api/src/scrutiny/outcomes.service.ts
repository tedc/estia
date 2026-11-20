import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CompleteOutcome,
  CreatedResponse,
  CreateMinutes,
  MinutesVersion,
  PublishedOutcomes,
  RecordCitizenshipEssay,
  RecordRecoveryResult,
  ReportCard,
  ScrutinyBoard,
  ScrutinyDebt,
  SetCoordinator,
  SetOutcome,
  StudentReportCards,
} from '@registro/contracts';
import {
  citizenshipEssays,
  classGroups,
  deferredOutcomes,
  memberships,
  periods,
  recoveryResults,
  schools,
  schoolYears,
  scrutinies,
  scrutinyDebts,
  scrutinyGrades,
  scrutinyMinutes,
  scrutinyStudents,
  students,
  subjects,
  type TenantTransaction,
  teachings,
} from '@registro/db';
import {
  checkDeferredOutcome,
  checkOutcome,
  classLabel,
  creditFor,
  DEFAULT_OUTCOME_RULES,
  isAdult,
  needsCitizenshipEssay,
  newId,
  type OutcomeInput,
  type OutcomeRules,
  proposeOutcome,
  publishedOutcome,
  type RecoveryOptOutDeclarer,
  scrutinyAverage,
  scrutinyMinutesDraft,
  tabelloneVisible,
} from '@registro/domain';
import { and, asc, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  isAdmin,
  relationToStudent,
  requireAnyRole,
  requireClassReadAccess,
  requireClassTeacherAccess,
  requireCouncilChair,
  teachesClass,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { lockAct } from '../common/locks';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import {
  publishedOutcomeRulesOf,
  reportCardShowsSubjectAbsences,
  schoolMeetingReportCardPolicy,
  scrutinyMinutesOf,
} from '../school-settings/criteria';
import { yearValidity } from '../students/validity';
import { subjectAbsenceCount } from '../subject-absences/subject-absences';
import { standingOptOuts } from '../support/recovery-opt-out.service';
import { myReceipt, receiptTraces } from './report-card-receipts';

const REFUSALS = {
  year_not_valid_required:
    'Con le assenze oltre il limite (deroghe comprese) l’anno non è valido: lo studente non è scrutinato.',
  year_valid: 'L’anno è valido: l’esclusione per la frequenza non si applica.',
  motivation_required: 'Questa decisione va motivata.',
  no_suspension_in_final_year: 'Nell’ultimo anno non c’è sospensione del giudizio.',
  debts_required: 'Con la sospensione del giudizio si indicano tutte le materie insufficienti.',
  debts_not_allowed: 'Le carenze si indicano solo con la sospensione del giudizio.',
  debt_not_insufficient: 'Una carenza riguarda una materia con voto insufficiente.',
  insufficient_grades: 'Con voti insufficienti lo studente non è ammesso così.',
  behaviour_insufficient: 'Il voto di comportamento non consente questo esito (L. 150/2024).',
  recovery_missing: 'Manca l’esito della prova di recupero di una carenza.',
  essay_missing: 'Con 6 in comportamento manca la valutazione dell’elaborato di cittadinanza.',
  essay_insufficient:
    'L’elaborato di cittadinanza non è sufficiente: lo studente non è ammesso così.',
} as const;

const className = classLabel;

/** The year of course of a class in a scrutinio: a section of the infanzia has none (ORD-9). */
function yearOfCourse(cls: { level: number | null }): number {
  if (cls.level === null)
    throw unprocessable(
      'class_without_year',
      'Una sezione dell’infanzia non ha anno di corso: lo scrutinio non vale per lei.',
    );
  return cls.level;
}

/**
 * Outcomes of the final scrutinio: the council decides them (rules of the domain refuse the
 * contradictory ones), debts and their recovery tests, the completion in September, the board
 * (tabellone), the report card data, the minutes (verbale) in versions.
 */
@Injectable()
export class OutcomesService {
  constructor(private readonly actions: SchoolActions) {}

  /** The administration designates the coordinator, a teacher of the class. */
  setCoordinator(
    ctx: SchoolContext,
    classGroupId: string,
    input: SetCoordinator,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, classGroupId));
      if (!cls) throw notFound('class_not_found', 'Classe inesistente.');
      const posts = await tx
        .select({ id: teachings.id })
        .from(teachings)
        .innerJoin(
          memberships,
          and(
            eq(memberships.userId, teachings.teacherId),
            inArray(memberships.role, ['teacher', 'class_coordinator']),
          ),
        )
        .where(
          and(eq(teachings.classGroupId, classGroupId), eq(teachings.teacherId, input.teacherId)),
        )
        .limit(1);
      if (posts.length === 0)
        throw badRequest('not_a_class_teacher', 'Il coordinatore deve insegnare nella classe.');
      await tx
        .update(classGroups)
        .set({ coordinatorId: input.teacherId })
        .where(eq(classGroups.id, classGroupId));
      return {
        result: { id: classGroupId },
        record: {
          action: 'class.coordinator',
          targetId: classGroupId,
          details: { teacherId: input.teacherId, previous: cls.coordinatorId },
        },
      };
    });
  }

  /** The council's decision for one student, with the debts of a suspended judgement. */
  setOutcome(ctx: SchoolContext, scrutinyId: string, input: SetOutcome): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const { scrutiny, cls } = await this.scrutinyOf(tx, scrutinyId);
      if (scrutiny.closedAt) throw unprocessable('scrutiny_closed', 'Lo scrutinio è chiuso.');
      if (!scrutiny.isFinal)
        throw unprocessable('not_final_scrutiny', 'L’esito si decide nello scrutinio finale.');
      await requireCouncilChair(tx, ctx, scrutiny.classGroupId);
      const facts = await this.factsOf(tx, scrutiny, cls, input.studentId);
      const debtSubjectIds = [...new Set(input.debts.map((d) => d.subjectId))];
      const check = checkOutcome(
        facts.input,
        { outcome: input.outcome, motivation: input.motivation ?? null, debtSubjectIds },
        await this.rules(tx),
      );
      if (!check.ok) throw badRequest(check.reason, REFUSALS[check.reason]);
      await tx
        .update(scrutinyStudents)
        .set({
          outcome: input.outcome,
          outcomeMotivation: input.motivation ?? null,
          updatedBy: ctx.userId,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(scrutinyStudents.scrutinyId, scrutinyId),
            eq(scrutinyStudents.studentId, input.studentId),
          ),
        );
      await tx
        .delete(scrutinyDebts)
        .where(
          and(
            eq(scrutinyDebts.scrutinyId, scrutinyId),
            eq(scrutinyDebts.studentId, input.studentId),
          ),
        );
      if (debtSubjectIds.length > 0)
        await tx.insert(scrutinyDebts).values(
          debtSubjectIds.map((subjectId) => ({
            id: newId('scrutinyDebt'),
            schoolId: ctx.schoolId,
            scrutinyId,
            studentId: input.studentId,
            subjectId,
            grade: facts.input.grades.find((g) => g.subjectId === subjectId)?.grade as number,
            note: input.debts.find((d) => d.subjectId === subjectId)?.note ?? null,
          })),
        );
      return {
        result: { id: scrutinyId },
        record: {
          action: 'scrutiny.outcome',
          targetId: scrutinyId,
          details: {
            studentId: input.studentId,
            outcome: input.outcome,
            debtSubjectIds,
            previous: facts.student.outcome,
          },
        },
      };
    });
  }

  /** Tabellone: grades, behaviour, average, credit, validity, proposed and decided outcome. */
  board(ctx: SchoolContext, scrutinyId: string): Promise<ScrutinyBoard> {
    return this.actions.read(ctx, async (tx) => {
      const { scrutiny, cls, period } = await this.scrutinyOf(tx, scrutinyId);
      await requireClassTeacherAccess(tx, ctx, scrutiny.classGroupId, todayInItaly());
      const people = await tx
        .select({
          row: scrutinyStudents,
          givenName: students.givenName,
          familyName: students.familyName,
        })
        .from(scrutinyStudents)
        .innerJoin(students, eq(students.id, scrutinyStudents.studentId))
        .where(eq(scrutinyStudents.scrutinyId, scrutinyId))
        .orderBy(asc(students.familyName), asc(students.givenName));
      const proposals = await tx
        .select()
        .from(scrutinyGrades)
        .where(eq(scrutinyGrades.scrutinyId, scrutinyId));
      const subjectRows = await this.subjectsOf(tx, proposals);
      const debts = await tx
        .select()
        .from(scrutinyDebts)
        .where(eq(scrutinyDebts.scrutinyId, scrutinyId));
      const deferred = await tx
        .select()
        .from(deferredOutcomes)
        .where(
          and(eq(deferredOutcomes.scrutinyId, scrutinyId), isNull(deferredOutcomes.cancelledAt)),
        );
      const validity = await yearValidity(
        tx,
        scrutiny.classGroupId,
        people.map((p) => p.row.studentId),
      );
      const rules = await this.rules(tx);
      return {
        scrutinyId,
        classGroupId: scrutiny.classGroupId,
        className: className(cls),
        periodName: period.name,
        isFinal: scrutiny.isFinal,
        closedAt: scrutiny.closedAt?.toISOString() ?? null,
        publishedAt: scrutiny.publishedAt?.toISOString() ?? null,
        subjects: subjectRows,
        students: people.map(({ row, givenName, familyName }) => {
          const own = proposals.filter((p) => p.studentId === row.studentId);
          const status = validity.get(row.studentId)?.status ?? 'unknown';
          const complete =
            row.behaviourGrade !== null && own.every((p) => p.proposedGrade !== null);
          return {
            studentId: row.studentId,
            givenName,
            familyName,
            grades: own.map((p) => ({ subjectId: p.subjectId, grade: p.proposedGrade })),
            behaviourGrade: row.behaviourGrade,
            finalAverage: row.finalAverage === null ? null : Number(row.finalAverage),
            credit: row.credit,
            validity: status,
            proposedOutcome:
              scrutiny.isFinal && complete
                ? proposeOutcome(
                    {
                      level: yearOfCourse(cls),
                      grades: own.map((p) => ({
                        subjectId: p.subjectId,
                        grade: p.proposedGrade as number,
                      })),
                      behaviourGrade: row.behaviourGrade as number,
                      yearValid: status !== 'over_limit',
                    },
                    rules,
                  ).outcome
                : null,
            outcome: row.outcome,
            debtSubjectIds: debts
              .filter((d) => d.studentId === row.studentId)
              .map((d) => d.subjectId),
            deferredOutcome: deferred.find((d) => d.studentId === row.studentId)?.outcome ?? null,
          };
        }),
      };
    });
  }

  /**
   * The chair publishes the tabellone of a closed final scrutinio to the families of the class
   * (SCR-3): once, who and when recorded; never withdrawn nor rewritten.
   */
  publish(ctx: SchoolContext, scrutinyId: string): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [locked] = await tx
        .select()
        .from(scrutinies)
        .where(eq(scrutinies.id, scrutinyId))
        .for('update');
      if (!locked) throw notFound('scrutiny_not_found', 'Scrutinio inesistente.');
      if (!locked.isFinal)
        throw unprocessable(
          'not_final_scrutiny',
          'Alle famiglie si pubblica il tabellone dello scrutinio finale.',
        );
      if (!locked.closedAt)
        throw unprocessable('scrutiny_open', 'Il tabellone si pubblica a scrutinio chiuso.');
      await requireCouncilChair(tx, ctx, locked.classGroupId);
      if (locked.publishedAt)
        throw unprocessable('outcomes_already_published', 'Il tabellone è già pubblicato.');
      const publishedAt = new Date();
      await tx
        .update(scrutinies)
        .set({ publishedAt, publishedBy: ctx.userId })
        .where(eq(scrutinies.id, scrutinyId));
      return {
        result: { id: scrutinyId },
        record: {
          action: 'scrutiny.publish',
          targetId: scrutinyId,
          details: { classGroupId: locked.classGroupId, publishedAt: publishedAt.toISOString() },
        },
      };
    });
  }

  /**
   * The tabellone of the class as the families read it: the last published final scrutinio,
   * only names and «ammesso / non ammesso» (Garante privacy). For whoever follows the class (its
   * families, its students, its teachers, the administration), while the school keeps it visible.
   */
  publishedOutcomes(ctx: SchoolContext, classGroupId: string): Promise<PublishedOutcomes> {
    return this.actions.read(ctx, async (tx) => {
      const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, classGroupId));
      if (!cls) throw notFound('class_not_found', 'Classe inesistente.');
      await requireClassReadAccess(tx, ctx, classGroupId, todayInItaly());
      const notPublished = () =>
        notFound('outcomes_not_published', 'Il tabellone della classe non è pubblicato.');
      const [row] = await tx
        .select({ scrutiny: scrutinies, period: periods, year: schoolYears })
        .from(scrutinies)
        .innerJoin(periods, eq(periods.id, scrutinies.periodId))
        .innerJoin(schoolYears, eq(schoolYears.id, periods.schoolYearId))
        .where(
          and(
            eq(scrutinies.classGroupId, classGroupId),
            eq(scrutinies.isFinal, true),
            isNotNull(scrutinies.publishedAt),
          ),
        )
        .orderBy(desc(scrutinies.publishedAt))
        .limit(1);
      const publishedAt = row?.scrutiny.publishedAt;
      if (!row || !publishedAt) throw notPublished();
      const rules = await publishedOutcomeRulesOf(tx);
      if (!tabelloneVisible(publishedAt, new Date(), rules)) throw notPublished();
      const people = await tx
        .select({
          studentId: scrutinyStudents.studentId,
          outcome: scrutinyStudents.outcome,
          givenName: students.givenName,
          familyName: students.familyName,
        })
        .from(scrutinyStudents)
        .innerJoin(students, eq(students.id, scrutinyStudents.studentId))
        .where(eq(scrutinyStudents.scrutinyId, row.scrutiny.id))
        .orderBy(asc(students.familyName), asc(students.givenName));
      const deferred = await tx
        .select({ studentId: deferredOutcomes.studentId, outcome: deferredOutcomes.outcome })
        .from(deferredOutcomes)
        .where(
          and(
            eq(deferredOutcomes.scrutinyId, row.scrutiny.id),
            isNull(deferredOutcomes.cancelledAt),
          ),
        );
      return {
        scrutinyId: row.scrutiny.id,
        classGroupId,
        className: className(cls),
        schoolYear: row.year.label,
        periodName: row.period.name,
        publishedAt: publishedAt.toISOString(),
        students: people.flatMap((p) =>
          p.outcome === null
            ? []
            : [
                {
                  studentId: p.studentId,
                  givenName: p.givenName,
                  familyName: p.familyName,
                  outcome: publishedOutcome(
                    p.outcome,
                    deferred.find((d) => d.studentId === p.studentId)?.outcome ?? null,
                    rules,
                  ),
                },
              ],
        ),
      };
    });
  }

  /**
   * The report cards of a student: the closed scrutinies they are in, newest first. For the
   * family (not excluded), the student and the staff who may see the student; each one is read
   * with `GET /scrutinies/:id/report-cards/:studentId`.
   */
  reportCardsOf(ctx: SchoolContext, studentId: string): Promise<StudentReportCards> {
    return this.actions.read(ctx, async (tx) => {
      const relation = await relationToStudent(tx, ctx, studentId, todayInItaly());
      const rows = await tx
        .select({ scrutiny: scrutinies, cls: classGroups, period: periods, year: schoolYears })
        .from(scrutinyStudents)
        .innerJoin(scrutinies, eq(scrutinies.id, scrutinyStudents.scrutinyId))
        .innerJoin(classGroups, eq(classGroups.id, scrutinies.classGroupId))
        .innerJoin(periods, eq(periods.id, scrutinies.periodId))
        .innerJoin(schoolYears, eq(schoolYears.id, periods.schoolYearId))
        .where(and(eq(scrutinyStudents.studentId, studentId), isNotNull(scrutinies.closedAt)))
        .orderBy(desc(scrutinies.closedAt));
      // The receipt of each pagella by the family, as the school takes it (HYB-10).
      const channel = (await schoolMeetingReportCardPolicy(tx)).reportCardReceipt;
      const traces = await receiptTraces(
        tx,
        rows.map((r) => r.scrutiny.id),
        [studentId],
      );
      const [student] = await tx
        .select({ birthDate: students.birthDate })
        .from(students)
        .where(eq(students.id, studentId));
      const reader = {
        userId: ctx.userId,
        relation,
        adult: !!student && isAdult(student.birthDate, todayInItaly()),
      };
      return rows.map((r) => ({
        scrutinyId: r.scrutiny.id,
        schoolYear: r.year.label,
        className: className(r.cls),
        periodName: r.period.name,
        isFinal: r.scrutiny.isFinal,
        closedAt: (r.scrutiny.closedAt as Date).toISOString(),
        receipt: myReceipt(traces, r.scrutiny.id, studentId, reader, channel),
      }));
    });
  }

  reportCard(ctx: SchoolContext, scrutinyId: string, studentId: string): Promise<ReportCard> {
    return this.actions.read(ctx, async (tx) => {
      const { scrutiny, cls, period, year } = await this.scrutinyOf(tx, scrutinyId);
      await relationToStudent(tx, ctx, studentId, todayInItaly());
      if (!scrutiny.closedAt)
        throw unprocessable('scrutiny_open', 'La pagella c’è solo a scrutinio chiuso.');
      const [person] = await tx
        .select({ row: scrutinyStudents, student: students })
        .from(scrutinyStudents)
        .innerJoin(students, eq(students.id, scrutinyStudents.studentId))
        .where(
          and(
            eq(scrutinyStudents.scrutinyId, scrutinyId),
            eq(scrutinyStudents.studentId, studentId),
          ),
        );
      if (!person)
        throw notFound('scrutiny_student_not_found', 'Studente non presente nello scrutinio.');
      const [school] = await tx.select().from(schools);
      const proposals = await tx
        .select()
        .from(scrutinyGrades)
        .where(
          and(eq(scrutinyGrades.scrutinyId, scrutinyId), eq(scrutinyGrades.studentId, studentId)),
        );
      const subjectRows = await this.subjectsOf(tx, proposals);
      const debts = await this.debtsWithRecovery(tx, scrutinyId, studentId);
      const [deferred] = await tx
        .select()
        .from(deferredOutcomes)
        .where(
          and(
            eq(deferredOutcomes.scrutinyId, scrutinyId),
            eq(deferredOutcomes.studentId, studentId),
            isNull(deferredOutcomes.cancelledAt),
          ),
        );
      const validity = (await yearValidity(tx, scrutiny.classGroupId, [studentId])).get(studentId);
      // Hours of absence per subject (REG-9), when the school shows them: those of the period,
      // of the whole year for the final scrutinio.
      const bySubject = (await reportCardShowsSubjectAbsences(tx))
        ? ((
            await subjectAbsenceCount(tx, scrutiny.classGroupId, [studentId], {
              from: scrutiny.isFinal ? year.startsOn : period.startsOn,
              to: period.endsOn,
            })
          ).byStudent.get(studentId) ?? new Map())
        : null;
      return {
        school: { name: school?.name ?? '', ministryCode: school?.ministryCode ?? '' },
        schoolYear: year.label,
        className: className(cls),
        period: { name: period.name, isFinal: scrutiny.isFinal },
        student: {
          studentId,
          givenName: person.student.givenName,
          familyName: person.student.familyName,
          birthDate: person.student.birthDate,
        },
        subjects: subjectRows.map((s) => ({
          subjectId: s.id,
          name: s.name,
          grade: proposals.find((p) => p.subjectId === s.id)?.proposedGrade as number,
          absentMinutes: bySubject ? (bySubject.get(s.id)?.missedMinutes ?? 0) : null,
        })),
        behaviourGrade: person.row.behaviourGrade as number,
        absentMinutes: validity?.countedAbsentMinutes ?? 0,
        finalAverage: person.row.finalAverage === null ? null : Number(person.row.finalAverage),
        credit: person.row.credit,
        outcome: person.row.outcome,
        debts: debts.map((d) => ({
          subjectName: d.subjectName,
          grade: d.grade,
          note: d.note,
          recoveryGrade: d.recovery?.grade ?? null,
        })),
        deferred: deferred
          ? { outcome: deferred.outcome, decidedOn: deferred.decidedOn, credit: deferred.credit }
          : null,
        closedAt: scrutiny.closedAt.toISOString(),
      };
    });
  }

  /** The debts of a student in closed final scrutini, with their recovery results. */
  debtsOfStudent(ctx: SchoolContext, studentId: string): Promise<ScrutinyDebt[]> {
    return this.actions.read(ctx, async (tx) => {
      await relationToStudent(tx, ctx, studentId, todayInItaly());
      const closed = await tx
        .select({ id: scrutinies.id, closedAt: scrutinies.closedAt })
        .from(scrutinies)
        .innerJoin(scrutinyDebts, eq(scrutinyDebts.scrutinyId, scrutinies.id))
        .where(eq(scrutinyDebts.studentId, studentId));
      const ids = [...new Set(closed.filter((c) => c.closedAt).map((c) => c.id))];
      const result: ScrutinyDebt[] = [];
      for (const id of ids) result.push(...(await this.debtsWithRecovery(tx, id, studentId)));
      return result;
    });
  }

  /** A recovery test, recorded by a teacher of the subject in the class or the administration. */
  recordRecovery(ctx: SchoolContext, input: RecordRecoveryResult): Promise<CreatedResponse> {
    const id = newId('recoveryResult');
    return this.actions.write(ctx, async (tx) => {
      const [debt] = await tx
        .select()
        .from(scrutinyDebts)
        .where(eq(scrutinyDebts.id, input.debtId));
      if (!debt) throw notFound('debt_not_found', 'Carenza inesistente.');
      const { scrutiny, period } = await this.scrutinyOf(tx, debt.scrutinyId);
      if (!scrutiny.closedAt)
        throw unprocessable('scrutiny_open', 'Le prove di recupero seguono lo scrutinio chiuso.');
      if (input.heldOn < period.endsOn)
        throw badRequest('recovery_before_scrutiny', 'La prova segue lo scrutinio.');
      if (
        !isAdmin(ctx) &&
        !(await teachesClass(tx, ctx.userId, scrutiny.classGroupId, period.endsOn, debt.subjectId))
      )
        throw forbidden(
          'not_your_subject',
          'Registra la prova un docente della materia o la segreteria.',
        );
      await tx.insert(recoveryResults).values({
        id,
        schoolId: ctx.schoolId,
        debtId: debt.id,
        heldOn: input.heldOn,
        grade: input.grade,
        note: input.note ?? null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'recovery_result.create',
          targetId: id,
          details: { debtId: debt.id, grade: input.grade },
        },
      };
    });
  }

  /**
   * A recovery result the September outcome rests on stays while that outcome stands: annul the
   * outcome first, so an admission never rests on an annulled act.
   */
  async cancelRecovery(
    ctx: SchoolContext,
    id: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const used = await this.actions.read(ctx, async (tx) => {
      const [row] = await tx
        .select({ debt: scrutinyDebts })
        .from(recoveryResults)
        .innerJoin(scrutinyDebts, eq(scrutinyDebts.id, recoveryResults.debtId))
        .where(eq(recoveryResults.id, id));
      if (!row) return false;
      const [outcome] = await tx
        .select({ id: deferredOutcomes.id })
        .from(deferredOutcomes)
        .where(
          and(
            eq(deferredOutcomes.scrutinyId, row.debt.scrutinyId),
            eq(deferredOutcomes.studentId, row.debt.studentId),
            isNull(deferredOutcomes.cancelledAt),
          ),
        );
      return Boolean(outcome);
    });
    if (used)
      throw unprocessable(
        'outcome_completed',
        'Su questa prova poggia l’esito di settembre: annulla prima l’esito.',
      );
    return this.cancel(ctx, id, input, recoveryResults, 'recovery_result');
  }

  /**
   * The elaborato di cittadinanza of a student suspended with 6 in behaviour, evaluated by the
   * council: recorded by its chair once the scrutinio is closed.
   */
  recordEssay(
    ctx: SchoolContext,
    scrutinyId: string,
    input: RecordCitizenshipEssay,
  ): Promise<CreatedResponse> {
    const id = newId('citizenshipEssay');
    return this.actions.write(ctx, async (tx) => {
      const { scrutiny, period } = await this.scrutinyOf(tx, scrutinyId);
      await requireCouncilChair(tx, ctx, scrutiny.classGroupId);
      const [person] = await tx
        .select()
        .from(scrutinyStudents)
        .where(
          and(
            eq(scrutinyStudents.scrutinyId, scrutinyId),
            eq(scrutinyStudents.studentId, input.studentId),
          ),
        );
      if (
        !scrutiny.closedAt ||
        person?.outcome !== 'suspended_judgement' ||
        !needsCitizenshipEssay(person.behaviourGrade)
      )
        throw unprocessable(
          'essay_not_required',
          'L’elaborato riguarda uno studente sospeso con 6 in comportamento, a scrutinio chiuso.',
        );
      if (input.heldOn < period.endsOn)
        throw badRequest('essay_before_scrutiny', 'L’elaborato segue lo scrutinio.');
      // A second evaluation is refused by the unique index (409 already_exists).
      await tx.insert(citizenshipEssays).values({
        id,
        schoolId: ctx.schoolId,
        scrutinyId,
        studentId: input.studentId,
        topic: input.topic,
        heldOn: input.heldOn,
        grade: input.grade,
        note: input.note ?? null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'citizenship_essay.create',
          targetId: id,
          details: { scrutinyId, studentId: input.studentId, grade: input.grade },
        },
      };
    });
  }

  /** Like a recovery result: it stays while the September outcome resting on it stands. */
  async cancelEssay(
    ctx: SchoolContext,
    id: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const used = await this.actions.read(ctx, async (tx) => {
      const [row] = await tx.select().from(citizenshipEssays).where(eq(citizenshipEssays.id, id));
      if (!row) return false;
      const [outcome] = await tx
        .select({ id: deferredOutcomes.id })
        .from(deferredOutcomes)
        .where(
          and(
            eq(deferredOutcomes.scrutinyId, row.scrutinyId),
            eq(deferredOutcomes.studentId, row.studentId),
            isNull(deferredOutcomes.cancelledAt),
          ),
        );
      return Boolean(outcome);
    });
    if (used)
      throw unprocessable(
        'outcome_completed',
        'Su questo elaborato poggia l’esito di settembre: annulla prima l’esito.',
      );
    return this.cancel(ctx, id, input, citizenshipEssays, 'citizenship_essay');
  }

  cancelDeferred(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.cancel(ctx, id, input, deferredOutcomes, 'deferred_outcome');
  }

  /**
   * Completing the final scrutinio of a suspended student (September): admitted when every debt
   * is recovered, with the new average and, in years III–IV, the credit; or not admitted.
   */
  complete(
    ctx: SchoolContext,
    scrutinyId: string,
    input: CompleteOutcome,
  ): Promise<CreatedResponse> {
    const id = newId('deferredOutcome');
    return this.actions.write(ctx, async (tx) => {
      const { scrutiny, cls } = await this.scrutinyOf(tx, scrutinyId);
      await requireCouncilChair(tx, ctx, scrutiny.classGroupId);
      const [person] = await tx
        .select()
        .from(scrutinyStudents)
        .where(
          and(
            eq(scrutinyStudents.scrutinyId, scrutinyId),
            eq(scrutinyStudents.studentId, input.studentId),
          ),
        );
      if (!scrutiny.closedAt || person?.outcome !== 'suspended_judgement')
        throw unprocessable(
          'not_suspended',
          'Si completa lo scrutinio chiuso di uno studente con giudizio sospeso.',
        );
      const debts = await this.debtsWithRecovery(tx, scrutinyId, input.studentId);
      const check = checkDeferredOutcome({
        recoveryGrades: debts.map((d) => d.recovery?.grade ?? null),
        outcome: input.outcome,
        motivation: input.motivation ?? null,
        ...(needsCitizenshipEssay(person.behaviourGrade)
          ? { essayGrade: (await this.essayOf(tx, scrutinyId, input.studentId))?.grade ?? null }
          : {}),
      });
      if (!check.ok) throw badRequest(check.reason, REFUSALS[check.reason]);
      let finalAverage: number | null = null;
      let credit: number | null = null;
      if (input.outcome === 'admitted') {
        const proposals = await tx
          .select()
          .from(scrutinyGrades)
          .where(
            and(
              eq(scrutinyGrades.scrutinyId, scrutinyId),
              eq(scrutinyGrades.studentId, input.studentId),
            ),
          );
        const recovered = new Map(debts.map((d) => [d.subjectId, d.recovery?.grade as number]));
        finalAverage = scrutinyAverage([
          ...proposals.map((p) => recovered.get(p.subjectId) ?? (p.proposedGrade as number)),
          person.behaviourGrade as number,
        ]);
        const decision = creditFor({
          level: yearOfCourse(cls),
          average: finalAverage as number,
          behaviourGrade: person.behaviourGrade as number,
          upper: input.upperBand,
        });
        if (!decision.ok)
          throw unprocessable(
            'credit_upper_band_not_allowed',
            'Il massimo della fascia richiede almeno 9 in comportamento.',
          );
        credit = decision.credit;
      }
      await tx.insert(deferredOutcomes).values({
        id,
        schoolId: ctx.schoolId,
        scrutinyId,
        studentId: input.studentId,
        outcome: input.outcome,
        motivation: input.motivation ?? null,
        finalAverage: finalAverage === null ? null : finalAverage.toFixed(2),
        credit,
        decidedOn: input.decidedOn,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'scrutiny.complete',
          targetId: id,
          details: { scrutinyId, studentId: input.studentId, outcome: input.outcome, credit },
        },
      };
    });
  }

  minutes(ctx: SchoolContext, scrutinyId: string): Promise<MinutesVersion[]> {
    return this.actions.read(ctx, async (tx) => {
      const { scrutiny } = await this.scrutinyOf(tx, scrutinyId);
      await requireClassTeacherAccess(tx, ctx, scrutiny.classGroupId, todayInItaly());
      const rows = await tx
        .select()
        .from(scrutinyMinutes)
        .where(eq(scrutinyMinutes.scrutinyId, scrutinyId))
        .orderBy(asc(scrutinyMinutes.version));
      return rows.map((r) => ({
        id: r.id,
        version: r.version,
        body: r.body,
        createdBy: r.createdBy,
        createdAt: r.createdAt.toISOString(),
        approvedAt: r.approvedAt?.toISOString() ?? null,
        approvedBy: r.approvedBy,
      }));
    });
  }

  /** A new version of the minutes; without a body, a draft from the data of the scrutinio. */
  addMinutes(
    ctx: SchoolContext,
    scrutinyId: string,
    input: CreateMinutes,
  ): Promise<CreatedResponse> {
    const id = newId('scrutinyMinutes');
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'scrutiny_minutes', scrutinyId);
      const { scrutiny, cls, period, year } = await this.scrutinyOf(tx, scrutinyId);
      await requireCouncilChair(tx, ctx, scrutiny.classGroupId);
      const versions = await tx
        .select()
        .from(scrutinyMinutes)
        .where(eq(scrutinyMinutes.scrutinyId, scrutinyId))
        .orderBy(desc(scrutinyMinutes.version));
      if (versions.some((v) => v.approvedAt))
        throw unprocessable('minutes_approved', 'Il verbale è già approvato.');
      const body = input.body ?? (await this.draft(tx, scrutiny, cls, period.name, year.label));
      const version = (versions[0]?.version ?? 0) + 1;
      await tx.insert(scrutinyMinutes).values({
        id,
        schoolId: ctx.schoolId,
        scrutinyId,
        version,
        body,
        createdBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'scrutiny.minutes', targetId: id, details: { scrutinyId, version } },
      };
    });
  }

  approveMinutes(
    ctx: SchoolContext,
    scrutinyId: string,
    version: number,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await lockAct(tx, 'scrutiny_minutes', scrutinyId);
      const { scrutiny } = await this.scrutinyOf(tx, scrutinyId);
      await requireCouncilChair(tx, ctx, scrutiny.classGroupId);
      const [row] = await tx
        .select()
        .from(scrutinyMinutes)
        .where(
          and(eq(scrutinyMinutes.scrutinyId, scrutinyId), eq(scrutinyMinutes.version, version)),
        );
      if (!row) throw notFound('minutes_not_found', 'Versione del verbale inesistente.');
      const [latest] = await tx
        .select({ version: scrutinyMinutes.version })
        .from(scrutinyMinutes)
        .where(eq(scrutinyMinutes.scrutinyId, scrutinyId))
        .orderBy(desc(scrutinyMinutes.version))
        .limit(1);
      if (latest && latest.version !== version)
        throw unprocessable('minutes_not_latest', 'Si approva l’ultima versione del verbale.');
      await tx
        .update(scrutinyMinutes)
        .set({ approvedAt: new Date(), approvedBy: ctx.userId })
        .where(eq(scrutinyMinutes.id, row.id));
      return {
        result: { id: row.id },
        record: { action: 'scrutiny.minutes_approve', targetId: row.id, details: { version } },
      };
    });
  }

  private async draft(
    tx: TenantTransaction,
    scrutiny: typeof scrutinies.$inferSelect,
    cls: typeof classGroups.$inferSelect,
    periodName: string,
    yearLabel: string,
  ) {
    const people = await tx
      .select({
        row: scrutinyStudents,
        givenName: students.givenName,
        familyName: students.familyName,
      })
      .from(scrutinyStudents)
      .innerJoin(students, eq(students.id, scrutinyStudents.studentId))
      .where(eq(scrutinyStudents.scrutinyId, scrutiny.id))
      .orderBy(asc(students.familyName), asc(students.givenName));
    const debts = await tx
      .select({ studentId: scrutinyDebts.studentId, name: subjects.name })
      .from(scrutinyDebts)
      .innerJoin(subjects, eq(subjects.id, scrutinyDebts.subjectId))
      .where(eq(scrutinyDebts.scrutinyId, scrutiny.id));
    const model = await scrutinyMinutesOf(tx);
    return scrutinyMinutesDraft(
      {
        className: className(cls),
        schoolYear: yearLabel,
        periodName,
        date: todayInItaly(),
        students: people.map((p) => ({
          name: `${p.familyName} ${p.givenName}`,
          outcome: p.row.outcome,
          debts: debts.filter((d) => d.studentId === p.row.studentId).map((d) => d.name),
        })),
      },
      model.template,
      model.labels,
    );
  }

  private async cancel(
    ctx: SchoolContext,
    id: string,
    input: CancelRequest,
    table: typeof recoveryResults | typeof deferredOutcomes | typeof citizenshipEssays,
    name: 'recovery_result' | 'deferred_outcome' | 'citizenship_essay',
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select({ id: table.id }).from(table).where(eq(table.id, id));
      if (!row) throw notFound(`${name}_not_found`, 'Atto inesistente.');
      await tx.update(table).set(cancellationBy(ctx, input.reason)).where(eq(table.id, id));
      return { result: { id }, record: { action: `${name}.cancel`, targetId: id, details: input } };
    });
  }

  private async essayOf(tx: TenantTransaction, scrutinyId: string, studentId: string) {
    const [row] = await tx
      .select()
      .from(citizenshipEssays)
      .where(
        and(
          eq(citizenshipEssays.scrutinyId, scrutinyId),
          eq(citizenshipEssays.studentId, studentId),
          isNull(citizenshipEssays.cancelledAt),
        ),
      );
    return row;
  }

  private async debtsWithRecovery(
    tx: TenantTransaction,
    scrutinyId: string,
    studentId: string,
  ): Promise<ScrutinyDebt[]> {
    const rows = await tx
      .select({ debt: scrutinyDebts, subjectName: subjects.name })
      .from(scrutinyDebts)
      .innerJoin(subjects, eq(subjects.id, scrutinyDebts.subjectId))
      .where(and(eq(scrutinyDebts.scrutinyId, scrutinyId), eq(scrutinyDebts.studentId, studentId)))
      .orderBy(asc(subjects.name));
    const results = rows.length
      ? await tx
          .select()
          .from(recoveryResults)
          .where(
            and(
              inArray(
                recoveryResults.debtId,
                rows.map((r) => r.debt.id),
              ),
              isNull(recoveryResults.cancelledAt),
            ),
          )
      : [];
    const optOuts = await standingOptOuts(
      tx,
      rows.map((r) => r.debt.id),
    );
    return rows.map(({ debt, subjectName }) => {
      const result = results.find((r) => r.debtId === debt.id);
      const optOut = optOuts.get(debt.id);
      return {
        id: debt.id,
        scrutinyId: debt.scrutinyId,
        studentId: debt.studentId,
        subjectId: debt.subjectId,
        subjectName,
        grade: debt.grade,
        note: debt.note,
        recovery: result
          ? { id: result.id, heldOn: result.heldOn, grade: result.grade, note: result.note }
          : null,
        optedOut: optOut !== undefined,
        optOut: optOut
          ? {
              id: optOut.id,
              declaredOn: optOut.declaredOn,
              declaredBy: optOut.declaredBy,
              declarer: optOut.declarer as RecoveryOptOutDeclarer,
            }
          : null,
      };
    });
  }

  private async factsOf(
    tx: TenantTransaction,
    scrutiny: typeof scrutinies.$inferSelect,
    cls: typeof classGroups.$inferSelect,
    studentId: string,
  ): Promise<{ input: OutcomeInput; student: typeof scrutinyStudents.$inferSelect }> {
    const [student] = await tx
      .select()
      .from(scrutinyStudents)
      .where(
        and(
          eq(scrutinyStudents.scrutinyId, scrutiny.id),
          eq(scrutinyStudents.studentId, studentId),
        ),
      );
    if (!student)
      throw notFound('scrutiny_student_not_found', 'Studente non presente nello scrutinio.');
    const proposals = await tx
      .select()
      .from(scrutinyGrades)
      .where(
        and(eq(scrutinyGrades.scrutinyId, scrutiny.id), eq(scrutinyGrades.studentId, studentId)),
      );
    const validity = (await yearValidity(tx, scrutiny.classGroupId, [studentId])).get(studentId);
    const yearValid = validity?.status !== 'over_limit';
    // A year not valid excludes from the scrutinio (DPR 122/2009, art. 14, c. 7): no grades needed,
    // and the only outcome is «year not valid» (a student withdrawn after 15 March, SEG-3).
    if (
      yearValid &&
      (student.behaviourGrade === null || proposals.some((p) => p.proposedGrade === null))
    )
      throw unprocessable(
        'scrutiny_incomplete',
        'Prima dell’esito servono tutti i voti e il voto di comportamento.',
      );
    return {
      student,
      input: {
        level: yearOfCourse(cls),
        grades: proposals
          .filter((p) => p.proposedGrade !== null)
          .map((p) => ({ subjectId: p.subjectId, grade: p.proposedGrade as number })),
        behaviourGrade: student.behaviourGrade ?? 0,
        yearValid,
      },
    };
  }

  private async rules(tx: TenantTransaction): Promise<OutcomeRules> {
    const [school] = await tx.select({ maxDebtSubjects: schools.maxDebtSubjects }).from(schools);
    return { ...DEFAULT_OUTCOME_RULES, maxDebtSubjects: school?.maxDebtSubjects ?? 3 };
  }

  private async subjectsOf(tx: TenantTransaction, proposals: { subjectId: string }[]) {
    const ids = [...new Set(proposals.map((p) => p.subjectId))];
    return ids.length
      ? tx
          .select({ id: subjects.id, name: subjects.name })
          .from(subjects)
          .where(inArray(subjects.id, ids))
          .orderBy(asc(subjects.name))
      : [];
  }

  private async scrutinyOf(tx: TenantTransaction, id: string) {
    const [row] = await tx
      .select({ scrutiny: scrutinies, cls: classGroups, period: periods, year: schoolYears })
      .from(scrutinies)
      .innerJoin(classGroups, eq(classGroups.id, scrutinies.classGroupId))
      .innerJoin(periods, eq(periods.id, scrutinies.periodId))
      .innerJoin(schoolYears, eq(schoolYears.id, periods.schoolYearId))
      .where(eq(scrutinies.id, id));
    if (!row) throw notFound('scrutiny_not_found', 'Scrutinio inesistente.');
    return row;
  }
}
