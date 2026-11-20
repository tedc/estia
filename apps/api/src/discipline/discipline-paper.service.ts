import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type {
  CancelNotePaperAcknowledgement,
  CancelRequest,
  CreatedResponse,
  DisciplineAcknowledgements,
  MeasureDelivery,
  RecordMeasureDelivery,
  RecordPaperAppeal,
} from '@registro/contracts';
import {
  disciplinaryAppeals,
  disciplinaryMeasureDeliveries,
  disciplinaryMeasures,
  disciplinaryMeasureViews,
  guardianships,
  notePaperAcknowledgements,
  noteStudents,
  notes,
  noteViews,
  students,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  checkMeasureDelivery,
  checkPaperAppeal,
  checkPaperRecord,
  checkRegisterStep,
  isAdult,
  measureNoticeProgress,
  newId,
  noteAcknowledgementProgress,
  noteAsksAcknowledgement,
} from '@registro/domain';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import {
  classOfStudent,
  relationToStudent,
  requireClassRegisterAccess,
  requireSpecialData,
  type StudentRelation,
  specialRelation,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import {
  cancelStandingPaperRecord,
  type PaperRecords,
  requirePaperRecord,
  standingPaperRecords,
} from '../common/paper-records';
import { categoriesById, toNote } from '../notes/note-categories.service';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { disciplinePaperPolicyOf } from '../school-settings/criteria';

const DELIVERIES: PaperRecords<typeof disciplinaryMeasureDeliveries> = {
  table: disciplinaryMeasureDeliveries,
  target: disciplinaryMeasureDeliveries.measureId,
};

const DELIVERY_REFUSALS = {
  paper_not_used:
    'La scuola comunica i provvedimenti solo nel registro: cambia la scelta in «Provvedimenti e note: registro e carta».',
  measure_cancelled: 'Il provvedimento è stato annullato.',
  delivery_date: 'La consegna è tra il giorno della decisione e oggi.',
  already_marked: 'La consegna è già registrata: annullala prima, con il motivo.',
} as const;

const APPEAL_REFUSALS = {
  paper_not_used:
    'La scuola riceve i ricorsi solo nel registro: cambia la scelta in «Provvedimenti e note: registro e carta».',
  measure_cancelled: 'Il provvedimento è stato annullato.',
  filed_date: 'Il ricorso è presentato tra il giorno della decisione e oggi.',
  appeal_out_of_time: 'Il termine per il ricorso era scaduto il giorno in cui è stato presentato.',
  appeal_standing: 'C’è già un ricorso su questo provvedimento.',
} as const;

const NOTE_REFUSALS = {
  paper_not_used:
    'La scuola raccoglie il «visto» delle note solo nel registro: cambia la scelta in «Provvedimenti e note: registro e carta».',
  note_not_asked: 'Per questa nota la scuola non chiede il «visto» della famiglia.',
  already_marked: 'Il «visto» sul diario è già segnato: annullalo prima, con il motivo.',
} as const;

const familyRelation = (relation: StudentRelation, adult: boolean) =>
  relation === 'guardian' || (relation === 'self' && adult);

/**
 * Disciplinary measures and notes between paper and register (HYB-8, on the blocks of HYB-1).
 * The family takes notice of a measure or gives the «visto» of a note in the register; the office
 * records the receipt of the letter signed by a guardian and the appeals that came on paper or by
 * PEC, with the day they were presented; a teacher marks the «visto» signed on the diary. Each
 * paper record is cancelled with a reason, never deleted. The school chooses which forms it uses.
 */
@Injectable()
export class DisciplinePaperService {
  constructor(private readonly actions: SchoolActions) {}

  /** Where the notices of a student's measures and notes stand, for who may see them. */
  forStudent(ctx: SchoolContext, studentId: string): Promise<DisciplineAcknowledgements> {
    const refusal = {
      action: 'discipline_acknowledgement.read_refused',
      targetId: studentId,
      details: { studentId },
    };
    // The notices of the measures are special data: the read is traced (SEC-10).
    return this.actions.recordedRead(ctx, refusal, async (tx) => {
      const today = todayInItaly();
      const relation = await relationToStudent(tx, ctx, studentId, today);
      const family = relation === 'guardian' || relation === 'self';
      // Measures are special data: the office without `students.special` sees only the notes.
      const seesMeasures = await specialRelation(tx, ctx, studentId, today).then(
        () => true,
        (error: unknown) => {
          if (error instanceof HttpException && error.getStatus() === HttpStatus.FORBIDDEN)
            return false;
          throw error;
        },
      );
      const policy = await disciplinePaperPolicyOf(tx);
      const measures = seesMeasures ? await this.measuresOf(tx, studentId, policy) : [];
      return {
        result: {
          channels: {
            measureNotice: policy.measureNotice,
            appeal: policy.appeal,
            noteAcknowledgement: policy.noteAcknowledgement,
          },
          measures,
          notes: await this.notesOf(tx, studentId, family, policy, today),
        },
        record: {
          action: 'discipline_acknowledgement.read',
          targetId: studentId,
          details: { studentId, measures: measures.length },
        },
      };
    });
  }

  private async measuresOf(
    tx: TenantTransaction,
    studentId: string,
    policy: Awaited<ReturnType<typeof disciplinePaperPolicyOf>>,
  ): Promise<DisciplineAcknowledgements['measures']> {
    const rows = await tx
      .select()
      .from(disciplinaryMeasures)
      .where(eq(disciplinaryMeasures.studentId, studentId))
      .orderBy(asc(disciplinaryMeasures.decidedOn), asc(disciplinaryMeasures.createdAt));
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const views = await tx
      .select()
      .from(disciplinaryMeasureViews)
      .where(inArray(disciplinaryMeasureViews.measureId, ids))
      .orderBy(asc(disciplinaryMeasureViews.createdAt));
    const deliveries = await tx
      .select()
      .from(disciplinaryMeasureDeliveries)
      .where(
        and(
          inArray(disciplinaryMeasureDeliveries.measureId, ids),
          isNull(disciplinaryMeasureDeliveries.cancelledAt),
        ),
      );
    const appeals = await tx
      .select()
      .from(disciplinaryAppeals)
      .where(
        and(inArray(disciplinaryAppeals.measureId, ids), isNull(disciplinaryAppeals.cancelledAt)),
      )
      .orderBy(desc(disciplinaryAppeals.filedOn));
    return rows.map((m) => {
      const seen = views.filter((v) => v.measureId === m.id);
      const d = deliveries.find((x) => x.measureId === m.id);
      const delivery: MeasureDelivery | null = d
        ? {
            id: d.id,
            recordedAt: d.createdAt.toISOString(),
            recordedBy: d.recordedBy,
            deliveredOn: d.deliveredOn,
            signerName: d.signerName,
            guardianUserId: d.guardianUserId,
          }
        : null;
      const appeal = appeals.find((a) => a.measureId === m.id);
      return {
        measureId: m.id,
        progress: measureNoticeProgress(
          {
            firstViewAt: seen[0]?.createdAt.toISOString() ?? null,
            deliveredOn: delivery?.deliveredOn ?? null,
          },
          policy,
          m.cancelledAt !== null,
        ),
        views: seen.map((v) => ({ userId: v.userId, at: v.createdAt.toISOString() })),
        delivery,
        appeal: appeal
          ? {
              id: appeal.id,
              filedOn: appeal.filedOn,
              via: appeal.via,
              decided: appeal.outcome !== null,
            }
          : null,
      };
    });
  }

  /** The student's notes (of the class they are in today), as the overview shows them. */
  private async notesOf(
    tx: TenantTransaction,
    studentId: string,
    family: boolean,
    policy: Awaited<ReturnType<typeof disciplinePaperPolicyOf>>,
    today: string,
  ): Promise<DisciplineAcknowledgements['notes']> {
    const classGroupId = await classOfStudent(tx, studentId, today);
    if (!classGroupId) return [];
    const rows = await tx
      .select()
      .from(notes)
      .where(eq(notes.classGroupId, classGroupId))
      .orderBy(asc(notes.date));
    if (rows.length === 0) return [];
    const ids = rows.map((n) => n.id);
    const links = await tx.select().from(noteStudents).where(inArray(noteStudents.noteId, ids));
    const categories = await categoriesById(tx);
    const mine = rows
      .map((n) =>
        toNote(
          n,
          links.filter((l) => l.noteId === n.id).map((l) => l.studentId),
          categories,
        ),
      )
      .filter((n) => n.studentIds.length === 0 || n.studentIds.includes(studentId))
      .filter((n) => !family || (n.visibleToFamily && !n.cancellation));
    if (mine.length === 0) return [];
    const mineIds = mine.map((n) => n.id);
    const views = await tx
      .select()
      .from(noteViews)
      .where(and(inArray(noteViews.noteId, mineIds), eq(noteViews.studentId, studentId)))
      .orderBy(asc(noteViews.createdAt));
    const papers = await tx
      .select()
      .from(notePaperAcknowledgements)
      .where(
        and(
          inArray(notePaperAcknowledgements.noteId, mineIds),
          eq(notePaperAcknowledgements.studentId, studentId),
          isNull(notePaperAcknowledgements.cancelledAt),
        ),
      );
    return mine.map((n) => {
      const seen = views.filter((v) => v.noteId === n.id);
      const p = papers.find((x) => x.noteId === n.id);
      const paper = p
        ? { id: p.id, recordedAt: p.createdAt.toISOString(), recordedBy: p.recordedBy }
        : null;
      const asked = noteAsksAcknowledgement(policy.noteAcknowledgementScope, {
        countsAsDisciplinary: n.countsAsDisciplinary,
        visibleToFamily: n.visibleToFamily,
        cancelled: n.cancellation !== null,
      });
      return {
        noteId: n.id,
        asked,
        progress: noteAcknowledgementProgress(
          {
            firstViewAt: seen[0]?.createdAt.toISOString() ?? null,
            paperAt: paper?.recordedAt ?? null,
          },
          policy,
          asked,
        ),
        views: seen.map((v) => ({ userId: v.userId, at: v.createdAt.toISOString() })),
        paper,
      };
    });
  }

  /**
   * The family takes notice of a measure in the register, with date and time: a guardian who may
   * act on the student's record, or the student of age. Once per person; a second time answers
   * the same.
   */
  acknowledgeMeasure(ctx: SchoolContext, measureId: string): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const measure = await this.measure(tx, measureId);
      await this.requireFamily(tx, ctx, measure.studentId);
      if (measure.cancelledAt)
        throw unprocessable('measure_cancelled', 'Il provvedimento è stato annullato.');
      if (!checkRegisterStep((await disciplinePaperPolicyOf(tx)).measureNotice).ok)
        throw unprocessable(
          'register_not_used',
          'La scuola consegna i provvedimenti su carta: la ricevuta la firmi in segreteria.',
        );
      await tx
        .insert(disciplinaryMeasureViews)
        .values({ schoolId: ctx.schoolId, measureId, userId: ctx.userId })
        .onConflictDoNothing();
      return {
        result: { id: measureId },
        record: { action: 'disciplinary_measure.acknowledge', targetId: measureId, details: {} },
      };
    });
  }

  /**
   * «Consegnato e firmato»: who keeps the special data records that a guardian signed the
   * receipt of the letter, on a day between the decision and today. Where the school takes paper.
   */
  recordDelivery(
    ctx: SchoolContext,
    measureId: string,
    input: RecordMeasureDelivery,
  ): Promise<CreatedResponse> {
    requireSpecialData(ctx);
    return this.actions.write(ctx, async (tx) => {
      const measure = await this.measure(tx, measureId);
      const standing = (await standingPaperRecords(tx, DELIVERIES, [measureId]))(measureId);
      requirePaperRecord(
        checkMeasureDelivery(await disciplinePaperPolicyOf(tx), {
          measureCancelled: measure.cancelledAt !== null,
          marked: standing !== null,
          decidedOn: measure.decidedOn,
          deliveredOn: input.deliveredOn,
          today: todayInItaly(),
        }),
        DELIVERY_REFUSALS,
      );
      let signerName = input.signerName ?? null;
      if (input.guardianUserId) {
        const [guardian] = await tx
          .select({ name: users.displayName })
          .from(guardianships)
          .innerJoin(users, eq(users.id, guardianships.userId))
          .where(
            and(
              eq(guardianships.studentId, measure.studentId),
              eq(guardianships.userId, input.guardianUserId),
              eq(guardianships.accessDenied, false),
            ),
          );
        if (!guardian)
          throw badRequest('guardian_not_found', 'Firma un genitore o tutore dello studente.');
        signerName ??= guardian.name;
      }
      const id = newId('disciplinaryMeasureDelivery');
      await tx.insert(disciplinaryMeasureDeliveries).values({
        id,
        schoolId: ctx.schoolId,
        measureId,
        deliveredOn: input.deliveredOn,
        signerName: signerName as string,
        guardianUserId: input.guardianUserId ?? null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        // The signer's name stays out of the log: the row keeps it.
        record: {
          action: 'disciplinary_measure.delivery',
          targetId: measureId,
          details: { deliveryId: id, deliveredOn: input.deliveredOn },
        },
      };
    });
  }

  /** The receipt was recorded by mistake: cancelled with a reason, never deleted. */
  cancelDelivery(
    ctx: SchoolContext,
    measureId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    requireSpecialData(ctx);
    return this.actions.write(ctx, async (tx) => {
      await this.measure(tx, measureId);
      const id = await cancelStandingPaperRecord(tx, ctx, DELIVERIES, measureId, input.reason, {
        code: 'delivery_not_found',
        message: 'La consegna di questo provvedimento non è registrata.',
      });
      return {
        result: { id },
        record: {
          action: 'disciplinary_measure.delivery_cancel',
          targetId: measureId,
          details: { deliveryId: id, reason: input.reason },
        },
      };
    });
  }

  /**
   * An appeal that came on paper or by PEC, recorded by who keeps the special data with the day
   * it was presented: the term counts from that day. The scanned paper is an attachment
   * (`disciplinary_appeal`); the grounds stay out of the audit log.
   */
  recordPaperAppeal(
    ctx: SchoolContext,
    measureId: string,
    input: RecordPaperAppeal,
  ): Promise<CreatedResponse> {
    requireSpecialData(ctx);
    return this.actions.write(ctx, async (tx) => {
      const measure = await this.measure(tx, measureId);
      const [standing] = await tx
        .select({ id: disciplinaryAppeals.id })
        .from(disciplinaryAppeals)
        .where(
          and(
            eq(disciplinaryAppeals.measureId, measureId),
            isNull(disciplinaryAppeals.cancelledAt),
          ),
        )
        .limit(1);
      const check = checkPaperAppeal(await disciplinePaperPolicyOf(tx), {
        measureCancelled: measure.cancelledAt !== null,
        standingAppeal: standing !== undefined,
        decidedOn: measure.decidedOn,
        filedOn: input.filedOn,
        today: todayInItaly(),
      });
      if (!check.ok) throw unprocessable(check.reason, APPEAL_REFUSALS[check.reason]);
      const id = newId('disciplinaryAppeal');
      await tx.insert(disciplinaryAppeals).values({
        id,
        schoolId: ctx.schoolId,
        measureId,
        filedOn: input.filedOn,
        filedBy: ctx.userId,
        via: input.via,
        signerName: input.signerName,
        grounds: input.grounds,
      });
      return {
        result: { id },
        record: {
          action: 'disciplinary_appeal.record_paper',
          targetId: id,
          details: { measureId, via: input.via, filedOn: input.filedOn },
        },
      };
    });
  }

  /** The «visto» of a note in the register, by the family of one of the students it is about. */
  acknowledgeNote(ctx: SchoolContext, noteId: string, studentId: string): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await this.requireFamily(tx, ctx, studentId);
      const policy = await disciplinePaperPolicyOf(tx);
      await this.requireAskedNote(tx, noteId, studentId, policy.noteAcknowledgementScope);
      if (!checkRegisterStep(policy.noteAcknowledgement).ok)
        throw unprocessable(
          'register_not_used',
          'La scuola raccoglie il «visto» delle note sul diario: firmalo lì.',
        );
      await tx
        .insert(noteViews)
        .values({ schoolId: ctx.schoolId, noteId, studentId, userId: ctx.userId })
        .onConflictDoNothing();
      return {
        result: { id: noteId },
        record: { action: 'note.acknowledge', targetId: noteId, details: { studentId } },
      };
    });
  }

  /**
   * «Visto firmato sul diario»: a teacher of the class (or the office) records that the family
   * signed the note on the diary. Where the school takes paper; once until cancelled.
   */
  markNoteOnPaper(ctx: SchoolContext, noteId: string, studentId: string): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const note = await this.note(tx, noteId);
      await requireClassRegisterAccess(tx, ctx, note.classGroupId, todayInItaly());
      const policy = await disciplinePaperPolicyOf(tx);
      const asked = await this.noteAsks(tx, note, studentId, policy.noteAcknowledgementScope);
      const standing = await this.standingNotePaper(tx, noteId, studentId);
      requirePaperRecord(
        checkPaperRecord(policy.noteAcknowledgement, {
          marked: standing !== undefined,
          refusal: asked ? null : 'note_not_asked',
        }),
        NOTE_REFUSALS,
      );
      const id = newId('notePaperAcknowledgement');
      await tx.insert(notePaperAcknowledgements).values({
        id,
        schoolId: ctx.schoolId,
        noteId,
        studentId,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'note.paper_acknowledge',
          targetId: noteId,
          details: { studentId, paperAcknowledgementId: id },
        },
      };
    });
  }

  /** The «visto» on the diary was marked by mistake: cancelled with a reason, never deleted. */
  cancelNoteOnPaper(
    ctx: SchoolContext,
    noteId: string,
    input: CancelNotePaperAcknowledgement,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const note = await this.note(tx, noteId);
      await requireClassRegisterAccess(tx, ctx, note.classGroupId, todayInItaly());
      const standing = await this.standingNotePaper(tx, noteId, input.studentId);
      if (!standing)
        throw notFound('paper_acknowledgement_not_found', 'Il «visto» sul diario non è segnato.');
      await tx
        .update(notePaperAcknowledgements)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(notePaperAcknowledgements.id, standing.id));
      return {
        result: { id: standing.id },
        record: {
          action: 'note.paper_acknowledge_cancel',
          targetId: noteId,
          details: {
            studentId: input.studentId,
            paperAcknowledgementId: standing.id,
            reason: input.reason,
          },
        },
      };
    });
  }

  /** A guardian who may act on the student's record, or the student of age. */
  private async requireFamily(tx: TenantTransaction, ctx: SchoolContext, studentId: string) {
    const today = todayInItaly();
    const relation = await relationToStudent(tx, ctx, studentId, today);
    const [student] = await tx
      .select({ birthDate: students.birthDate })
      .from(students)
      .where(eq(students.id, studentId));
    if (!familyRelation(relation, !!student && isAdult(student.birthDate, today)))
      throw forbidden(
        'family_required',
        'Prende visione la famiglia, o lo studente maggiorenne, con il proprio accesso.',
      );
  }

  /** The note asks the «visto» for this student: about them (or the whole class) and in scope. */
  private async requireAskedNote(
    tx: TenantTransaction,
    noteId: string,
    studentId: string,
    scope: Parameters<typeof noteAsksAcknowledgement>[0],
  ) {
    const note = await this.note(tx, noteId);
    if (!(await this.noteAsks(tx, note, studentId, scope)))
      throw unprocessable('note_not_asked', NOTE_REFUSALS.note_not_asked);
  }

  private async noteAsks(
    tx: TenantTransaction,
    note: typeof notes.$inferSelect,
    studentId: string,
    scope: Parameters<typeof noteAsksAcknowledgement>[0],
  ): Promise<boolean> {
    const links = await tx.select().from(noteStudents).where(eq(noteStudents.noteId, note.id));
    const about =
      links.length === 0
        ? (await classOfStudent(tx, studentId, note.date)) === note.classGroupId
        : links.some((l) => l.studentId === studentId);
    if (!about) throw badRequest('student_not_in_note', 'La nota non riguarda questo studente.');
    const view = toNote(
      note,
      links.map((l) => l.studentId),
      await categoriesById(tx),
    );
    return noteAsksAcknowledgement(scope, {
      countsAsDisciplinary: view.countsAsDisciplinary,
      visibleToFamily: view.visibleToFamily,
      cancelled: view.cancellation !== null,
    });
  }

  private async standingNotePaper(tx: TenantTransaction, noteId: string, studentId: string) {
    const [row] = await tx
      .select({ id: notePaperAcknowledgements.id })
      .from(notePaperAcknowledgements)
      .where(
        and(
          eq(notePaperAcknowledgements.noteId, noteId),
          eq(notePaperAcknowledgements.studentId, studentId),
          isNull(notePaperAcknowledgements.cancelledAt),
        ),
      )
      .limit(1);
    return row;
  }

  private async measure(tx: TenantTransaction, id: string) {
    const [row] = await tx
      .select()
      .from(disciplinaryMeasures)
      .where(eq(disciplinaryMeasures.id, id));
    if (!row) throw notFound('disciplinary_measure_not_found', 'Provvedimento inesistente.');
    return row;
  }

  private async note(tx: TenantTransaction, id: string) {
    const [row] = await tx.select().from(notes).where(eq(notes.id, id));
    if (!row) throw notFound('note_not_found', 'Nota inesistente.');
    return row;
  }
}
