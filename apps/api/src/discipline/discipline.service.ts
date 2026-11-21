import { Injectable } from '@nestjs/common';
import type {
  Appeal,
  CancelRequest,
  CreateDisciplinaryMeasure,
  CreatedResponse,
  DecideAppeal,
  DisciplinaryMeasure,
  FileAppeal,
} from '@registro/contracts';
import {
  disciplinaryAppeals,
  disciplinaryMeasureNotes,
  disciplinaryMeasures,
  noteStudents,
  notes,
  students,
  type TenantTransaction,
} from '@registro/db';
import {
  checkAppeal,
  checkDisciplinaryMeasure,
  checkRegisterStep,
  isAdult,
  newId,
} from '@registro/domain';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  classOfStudent,
  hasCapability,
  isAdmin,
  isClassCoordinator,
  PRESIDENZA_ROLES,
  relationToStudent,
  requireAnyRole,
  requireSpecialData,
  specialRelation,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { familyOf, notify } from '../common/notify';
import { categoriesById, noteCountsAsDisciplinary } from '../notes/note-categories.service';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { disciplinePaperPolicyOf } from '../school-settings/criteria';

const REFUSALS = {
  days_required: 'Una sospensione indica i giorni.',
  days_not_allowed: 'Solo le sospensioni hanno dei giorni.',
  start_required: 'Una sospensione indica il primo giorno.',
  dates_out_of_order: 'Date in ordine: decisione, inizio, fine.',
  body_not_competent:
    'Un allontanamento oltre i 15 giorni lo decide il consiglio d’istituto (DPR 249/1998, art. 4).',
} as const;

/**
 * Disciplinary measures: decided by a body, recorded by the presidenza, the secretariat or the
 * coordinator of the student's class; seen by the presidenza, the student's teachers, guardians
 * and the student, nobody else.
 */
@Injectable()
export class DisciplineService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateDisciplinaryMeasure): Promise<CreatedResponse> {
    const id = newId('disciplinaryMeasure');
    return this.actions.write(ctx, async (tx) => {
      const classGroupId = await classOfStudent(tx, input.studentId, input.decidedOn);
      if (!classGroupId)
        throw badRequest('student_not_enrolled', 'Lo studente non era iscritto in quella data.');
      await this.requireRecorder(tx, ctx, classGroupId, input.decidedOn);
      const check = checkDisciplinaryMeasure({
        body: input.body,
        kind: input.kind,
        decidedOn: input.decidedOn,
        startsOn: input.startsOn ?? null,
        endsOn: input.endsOn ?? null,
        days: input.days ?? null,
      });
      if (!check.ok) throw badRequest(check.reason, REFUSALS[check.reason]);
      const noteIds = [...new Set(input.noteIds)];
      await this.requireNotesOf(tx, noteIds, input.studentId, classGroupId, input.decidedOn);
      await tx.insert(disciplinaryMeasures).values({
        id,
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        body: input.body,
        kind: input.kind,
        decidedOn: input.decidedOn,
        startsOn: input.startsOn ?? null,
        endsOn: input.endsOn ?? null,
        days: input.days ?? null,
        description: input.description,
        recordedBy: ctx.userId,
      });
      if (noteIds.length > 0)
        await tx
          .insert(disciplinaryMeasureNotes)
          .values(noteIds.map((noteId) => ({ schoolId: ctx.schoolId, measureId: id, noteId })));
      // The family is told (DPR 249/1998): the notification carries no text, only the act.
      await notify(tx, ctx.userId, ctx.schoolId, {
        kind: 'note',
        targetId: id,
        studentId: input.studentId,
        userIds: await familyOf(tx, [input.studentId], input.decidedOn),
      });
      return {
        result: { id },
        record: {
          action: 'disciplinary_measure.create',
          targetId: id,
          details: { studentId: input.studentId, body: input.body, kind: input.kind },
        },
      };
    });
  }

  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireSpecialData(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select({ id: disciplinaryMeasures.id })
        .from(disciplinaryMeasures)
        .where(eq(disciplinaryMeasures.id, id));
      if (!row) throw notFound('disciplinary_measure_not_found', 'Provvedimento inesistente.');
      await tx
        .update(disciplinaryMeasures)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(disciplinaryMeasures.id, id));
      return {
        result: { id },
        record: { action: 'disciplinary_measure.cancel', targetId: id, details: input },
      };
    });
  }

  /** Disciplinary measures are special-category data: every read is traced (SEC-10). */
  forStudent(ctx: SchoolContext, studentId: string): Promise<DisciplinaryMeasure[]> {
    const refusal = {
      action: 'disciplinary_measure.read_refused',
      targetId: studentId,
      details: { studentId },
    };
    return this.actions.recordedRead(ctx, refusal, async (tx) => {
      await specialRelation(tx, ctx, studentId, todayInItaly());
      const rows = await tx
        .select()
        .from(disciplinaryMeasures)
        .where(eq(disciplinaryMeasures.studentId, studentId))
        .orderBy(asc(disciplinaryMeasures.decidedOn), asc(disciplinaryMeasures.createdAt));
      const links = rows.length
        ? await tx
            .select()
            .from(disciplinaryMeasureNotes)
            .where(
              inArray(
                disciplinaryMeasureNotes.measureId,
                rows.map((r) => r.id),
              ),
            )
        : [];
      const result = rows.map((r) => ({
        id: r.id,
        studentId: r.studentId,
        body: r.body,
        kind: r.kind,
        decidedOn: r.decidedOn,
        startsOn: r.startsOn,
        endsOn: r.endsOn,
        days: r.days,
        description: r.description,
        noteIds: links.filter((l) => l.measureId === r.id).map((l) => l.noteId),
        recordedBy: r.recordedBy,
        cancellation: cancellationOf(r),
      }));
      return {
        result,
        record: {
          action: 'disciplinary_measure.read',
          targetId: studentId,
          details: { studentId, count: result.length },
        },
      };
    });
  }

  /** The administration, or the coordinator teaching in the student's class. */
  private async requireRecorder(
    tx: TenantTransaction,
    ctx: SchoolContext,
    classGroupId: string,
    date: string,
  ) {
    if (hasCapability(ctx, 'students.special')) return;
    if (await isClassCoordinator(tx, ctx, classGroupId, date)) return;
    throw forbidden(
      'recorder_required',
      'Registra il provvedimento la presidenza, la segreteria o il coordinatore della classe.',
    );
  }

  /**
   * Linked notes are notes counting as disciplinary (by the school's category, or by kind) of the
   * student's class, not cancelled, written by the day of the decision, about this student or
   * the whole class.
   */
  private async requireNotesOf(
    tx: TenantTransaction,
    noteIds: string[],
    studentId: string,
    classGroupId: string,
    decidedOn: string,
  ) {
    if (noteIds.length === 0) return;
    const rows = await tx.select().from(notes).where(inArray(notes.id, noteIds));
    const links = await tx.select().from(noteStudents).where(inArray(noteStudents.noteId, noteIds));
    const categories = await categoriesById(tx);
    const fits = (note: (typeof rows)[number]) => {
      const about = links.filter((l) => l.noteId === note.id).map((l) => l.studentId);
      return (
        noteCountsAsDisciplinary(note, categories) &&
        note.classGroupId === classGroupId &&
        note.cancelledAt === null &&
        note.date <= decidedOn &&
        (about.length === 0 || about.includes(studentId))
      );
    };
    if (rows.length !== noteIds.length || !rows.every(fits))
      throw badRequest(
        'note_not_linkable',
        'Si collegano note disciplinari della classe, sullo studente o su tutta la classe.',
      );
  }

  /**
   * An appeal to the organo di garanzia: a guardian who may act on the student's record, or the
   * student of age, within the days of the rule (DEFAULT_APPEAL_DAYS). One standing appeal per
   * measure; the grounds stay out of the audit log.
   */
  fileAppeal(ctx: SchoolContext, measureId: string, input: FileAppeal): Promise<CreatedResponse> {
    const id = newId('disciplinaryAppeal');
    return this.actions.write(ctx, async (tx) => {
      const measure = await this.measure(tx, measureId);
      const today = todayInItaly();
      const relation = await relationToStudent(tx, ctx, measure.studentId, today);
      const [student] = await tx
        .select({ birthDate: students.birthDate })
        .from(students)
        .where(eq(students.id, measure.studentId));
      const mayFile =
        relation === 'guardian' ||
        (relation === 'self' && !!student && isAdult(student.birthDate, today));
      if (!mayFile)
        throw forbidden(
          'appeal_not_allowed',
          'Il ricorso lo presenta la famiglia o lo studente maggiorenne.',
        );
      if (measure.cancelledAt)
        throw unprocessable('measure_cancelled', 'Il provvedimento è stato annullato.');
      // The school may take appeals only on paper or by PEC (HYB-8): the office records them.
      if (!checkRegisterStep((await disciplinePaperPolicyOf(tx)).appeal).ok)
        throw unprocessable(
          'register_not_used',
          'La scuola riceve i ricorsi su carta o via PEC: consegnalo in segreteria.',
        );
      const check = checkAppeal(measure.decidedOn, today);
      if (!check.ok) throw unprocessable(check.reason, 'Il termine per il ricorso è scaduto.');
      await tx.insert(disciplinaryAppeals).values({
        id,
        schoolId: ctx.schoolId,
        measureId,
        filedOn: today,
        filedBy: ctx.userId,
        grounds: input.grounds,
      });
      return {
        result: { id },
        record: { action: 'disciplinary_appeal.file', targetId: id, details: { measureId } },
      };
    });
  }

  /**
   * The decision of the organo di garanzia (chaired by the principal), once: an accepted appeal
   * annuls the measure with the reason, a rejected one leaves it standing.
   */
  decideAppeal(ctx: SchoolContext, id: string, input: DecideAppeal): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [appeal] = await tx
        .select()
        .from(disciplinaryAppeals)
        .where(eq(disciplinaryAppeals.id, id));
      if (!appeal) throw notFound('appeal_not_found', 'Ricorso inesistente.');
      if (appeal.cancelledAt)
        throw unprocessable('appeal_withdrawn', 'Il ricorso è stato ritirato.');
      if (appeal.outcome) throw unprocessable('appeal_decided', 'Il ricorso è già stato deciso.');
      if (input.decidedOn < appeal.filedOn || input.decidedOn > todayInItaly())
        throw badRequest('decision_date', 'La decisione segue il ricorso e non è nel futuro.');
      await tx
        .update(disciplinaryAppeals)
        .set({
          outcome: input.outcome,
          decidedOn: input.decidedOn,
          decidedBy: ctx.userId,
          decisionReason: input.reason,
        })
        .where(eq(disciplinaryAppeals.id, id));
      if (input.outcome === 'accepted')
        await tx
          .update(disciplinaryMeasures)
          .set(cancellationBy(ctx, `Ricorso accolto dall'organo di garanzia: ${input.reason}`))
          .where(
            and(
              eq(disciplinaryMeasures.id, appeal.measureId),
              isNull(disciplinaryMeasures.cancelledAt),
            ),
          );
      return {
        result: { id },
        record: {
          action: 'disciplinary_appeal.decide',
          targetId: id,
          details: {
            measureId: appeal.measureId,
            outcome: input.outcome,
            decidedOn: input.decidedOn,
          },
        },
      };
    });
  }

  /** The appeals of a measure: who may see the measure. */
  appeals(ctx: SchoolContext, measureId: string): Promise<Appeal[]> {
    const refusal = { action: 'disciplinary_appeal.read_refused', targetId: measureId };
    return this.actions.recordedRead(ctx, refusal, async (tx) => {
      const measure = await this.measure(tx, measureId);
      await specialRelation(tx, ctx, measure.studentId, todayInItaly());
      const rows = await tx
        .select()
        .from(disciplinaryAppeals)
        .where(eq(disciplinaryAppeals.measureId, measureId))
        .orderBy(asc(disciplinaryAppeals.filedOn));
      const result = rows.map((r) => ({
        id: r.id,
        measureId: r.measureId,
        filedOn: r.filedOn,
        filedBy: r.filedBy,
        via: r.via,
        signerName: r.signerName,
        grounds: r.grounds,
        outcome: r.outcome as Appeal['outcome'],
        decidedOn: r.decidedOn,
        decisionReason: r.decisionReason,
        cancellation: cancellationOf(r),
      }));
      return {
        result,
        record: {
          action: 'disciplinary_appeal.read',
          targetId: measureId,
          details: { studentId: measure.studentId, count: result.length },
        },
      };
    });
  }

  private async measure(tx: TenantTransaction, id: string) {
    const [row] = await tx
      .select()
      .from(disciplinaryMeasures)
      .where(eq(disciplinaryMeasures.id, id));
    if (!row) throw notFound('disciplinary_measure_not_found', 'Provvedimento inesistente.');
    return row;
  }
}
