import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  ClassEvent,
  CreateClassEvent,
  CreatedResponse,
  ExitClearance,
} from '@registro/contracts';
import {
  classEvents,
  classExitPaperVistos,
  classGroups,
  communications,
  substitutions,
  type TenantTransaction,
} from '@registro/db';
import { checkClassEvent, checkPaperRecord, newId, readableInClass } from '@registro/domain';
import { and, asc, eq, gte, isNull, lte } from 'drizzle-orm';
import { isAdmin, requireClassReadAccess, requireClassRegisterAccess } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancelStandingPaperRecord, requirePaperRecord } from '../common/paper-records';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { classExitClearanceOf } from '../school-settings/criteria';
import { cancelClassChange, noticeOfClassChange } from './class-changes';
import { clearancesOf, currentEarlyExit, exitClearanceView, paperVistosOf } from './exit-clearance';

const REFUSALS = {
  communication_required: 'Indica la comunicazione letta in classe.',
  communication_not_allowed: 'Una comunicazione si collega solo a «comunicazione letta in classe».',
  note_required: 'Scrivi che cosa è successo.',
  invalid_slots: 'Indica la prima e l’ultima ora, in ordine, oppure nessuna per tutto il giorno.',
} as const;

/** Annotations of the class register: what happened to the whole class on a day. */
@Injectable()
export class ClassEventsService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateClassEvent): Promise<CreatedResponse> {
    const id = newId('classEvent');
    return this.actions.write(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, input.classGroupId, input.date);
      const check = checkClassEvent({
        kind: input.kind,
        hasCommunication: input.communicationId !== undefined,
        fromSlot: input.fromSlot ?? null,
        toSlot: input.toSlot ?? null,
        note: input.note ?? null,
      });
      if (!check.ok) throw badRequest(check.reason, REFUSALS[check.reason]);
      if (input.communicationId) {
        const [communication] = await tx
          .select()
          .from(communications)
          .where(eq(communications.id, input.communicationId));
        if (!communication) throw notFound('communication_not_found', 'Comunicazione inesistente.');
        const [cls] = await tx
          .select({ campusId: classGroups.campusId })
          .from(classGroups)
          .where(eq(classGroups.id, input.classGroupId));
        if (
          !readableInClass(
            {
              scope: communication.scope,
              classGroupId: communication.classGroupId,
              withdrawn: communication.cancelledAt !== null,
              campusId: communication.campusId,
            },
            input.classGroupId,
            cls?.campusId ?? null,
          )
        )
          throw badRequest(
            'communication_not_for_class',
            'Si legge in classe una comunicazione alla classe, al suo plesso o a tutta la scuola, non ritirata.',
          );
      }
      await tx.insert(classEvents).values({
        id,
        schoolId: ctx.schoolId,
        classGroupId: input.classGroupId,
        date: input.date,
        kind: input.kind,
        fromSlot: input.fromSlot ?? null,
        toSlot: input.toSlot ?? null,
        note: input.note ?? null,
        communicationId: input.communicationId ?? null,
        authorId: ctx.userId,
      });
      // A late entry or an early exit: the families get the same notice as from the cover
      // dashboard, if the school tells them (SUB-8).
      const noticeId =
        input.kind === 'late_entry' || input.kind === 'early_exit'
          ? await noticeOfClassChange(tx, ctx, id)
          : null;
      return {
        result: { id },
        record: {
          action: 'class_event.create',
          targetId: id,
          details: {
            classGroupId: input.classGroupId,
            kind: input.kind,
            communicationId: input.communicationId ?? null,
            ...(noticeId ? { noticeId } : {}),
          },
        },
      };
    });
  }

  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(classEvents).where(eq(classEvents.id, id));
      if (!row) throw notFound('class_event_not_found', 'Annotazione inesistente.');
      if (!isAdmin(ctx) && row.authorId !== ctx.userId)
        throw forbidden(
          'not_your_record',
          'Può annullare l’annotazione solo chi l’ha scritta o la presidenza.',
        );
      // The early exit of an anticipation goes with it: the presidenza takes back the substitution.
      const [anticipation] = await tx
        .select({ id: substitutions.id })
        .from(substitutions)
        .where(and(eq(substitutions.classEventId, id), isNull(substitutions.cancelledAt)))
        .limit(1);
      if (anticipation)
        throw unprocessable(
          'class_event_of_anticipation',
          'È l’uscita di un anticipo: annulla la supplenza e l’uscita si annulla con lei.',
        );
      // A late entry or an early exit decided that morning: its notice to the families goes too,
      // and they are told it is taken back (SUB-8).
      let noticeId: string | null = null;
      if (row.cancelledAt === null)
        ({ noticeId } = await cancelClassChange(tx, ctx, id, input.reason));
      else
        await tx
          .update(classEvents)
          .set(cancellationBy(ctx, input.reason))
          .where(eq(classEvents.id, id));
      return {
        result: { id },
        record: {
          action: 'class_event.cancel',
          targetId: id,
          details: { ...input, ...(noticeId ? { noticeId } : {}) },
        },
      };
    });
  }

  /** The class staff and the families of the class read the annotations. */
  list(ctx: SchoolContext, classGroupId: string, from: string, to: string): Promise<ClassEvent[]> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassReadAccess(tx, ctx, classGroupId, to);
      const rows = await tx
        .select({ event: classEvents, title: communications.title })
        .from(classEvents)
        .leftJoin(communications, eq(communications.id, classEvents.communicationId))
        .where(
          and(
            eq(classEvents.classGroupId, classGroupId),
            gte(classEvents.date, from),
            lte(classEvents.date, to),
          ),
        )
        .orderBy(asc(classEvents.date), asc(classEvents.fromSlot), asc(classEvents.createdAt));
      return rows.map(({ event: r, title }) => ({
        id: r.id,
        classGroupId: r.classGroupId,
        date: r.date,
        kind: r.kind,
        fromSlot: r.fromSlot,
        toSlot: r.toSlot,
        note: r.note,
        communicationId: r.communicationId,
        communicationTitle: title,
        authorId: r.authorId,
        cancellation: cancellationOf(r),
      }));
    });
  }

  /**
   * Who may leave when the class leaves early that day (SUB-10): every enrolled student with the
   * clearance and how it was given. For who keeps the class register that day: its teachers, the
   * substitute or who has an hour there, the presidenza and the office. Only the clearance: the
   * receipts of other notices stay with their author.
   */
  clearance(ctx: SchoolContext, classGroupId: string, date: string): Promise<ExitClearance> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, classGroupId, date);
      return exitClearanceView(tx, classGroupId, date);
    });
  }

  /**
   * «Visto sul diario» (SUB-10): who keeps the class register that day saw, on the diary of a
   * minor, a guardian's visto of the early exit, and records it (a paper act of HYB-1: author and
   * date, cancelled with a reason, never deleted). Only for the exit that holds, where the school
   * takes paper, for a student of the class who still needs it.
   */
  recordPaperVisto(
    ctx: SchoolContext,
    classEventId: string,
    studentId: string,
  ): Promise<CreatedResponse> {
    const id = newId('classExitPaperVisto');
    return this.actions.write(ctx, async (tx) => {
      const exit = await this.standingExit(tx, ctx, classEventId);
      const policy = await classExitClearanceOf(tx);
      const [row] = await clearancesOf(tx, exit, policy, [studentId]);
      if (!row)
        throw unprocessable(
          'student_not_in_class',
          'Lo studente non è iscritto a questa classe in quel giorno.',
        );
      const needed = row.clearance.reason !== 'adult' && row.clearance.reason !== 'not_required';
      requirePaperRecord(
        checkPaperRecord(policy.vistoChannel, {
          marked: row.paperVisto !== null,
          refusal: needed ? null : ('visto_not_needed' as const),
        }),
        {
          paper_not_used: 'La scuola prende il visto solo nel registro: il diario non vale.',
          already_marked: 'Il visto sul diario è già registrato: annullalo prima, se è sbagliato.',
          visto_not_needed:
            'Per questo studente il visto non serve: è maggiorenne o la scuola non lo chiede.',
        },
      );
      await tx.insert(classExitPaperVistos).values({
        id,
        schoolId: ctx.schoolId,
        classEventId,
        studentId,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'class_exit_paper_visto.create',
          targetId: id,
          details: { classEventId, studentId },
        },
      };
    });
  }

  /** Takes back a wrong «visto sul diario», with a reason: cancelled, never deleted (SUB-10). */
  cancelPaperVisto(
    ctx: SchoolContext,
    classEventId: string,
    studentId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [event] = await tx.select().from(classEvents).where(eq(classEvents.id, classEventId));
      if (event?.kind !== 'early_exit')
        throw notFound('class_event_not_found', 'Uscita anticipata inesistente.');
      await requireClassRegisterAccess(tx, ctx, event.classGroupId, event.date);
      const id = await cancelStandingPaperRecord(
        tx,
        ctx,
        paperVistosOf(classEventId),
        studentId,
        input.reason,
        { code: 'paper_visto_not_found', message: 'Non c’è un visto sul diario da annullare.' },
      );
      return {
        result: { id },
        record: {
          action: 'class_exit_paper_visto.cancel',
          targetId: id,
          details: { classEventId, studentId, reason: input.reason },
        },
      };
    });
  }

  /** The early exit that holds for its class that day, readable by who keeps its register. */
  private async standingExit(tx: TenantTransaction, ctx: SchoolContext, classEventId: string) {
    const [event] = await tx.select().from(classEvents).where(eq(classEvents.id, classEventId));
    if (event?.kind !== 'early_exit')
      throw notFound('class_event_not_found', 'Uscita anticipata inesistente.');
    await requireClassRegisterAccess(tx, ctx, event.classGroupId, event.date);
    const exit = await currentEarlyExit(tx, event.classGroupId, event.date);
    if (!exit || exit.event.id !== classEventId)
      throw unprocessable(
        'class_change_superseded',
        'Questa uscita non vale più: la classe esce a un’altra ora. Registra il visto su quella.',
      );
    return exit;
  }
}
