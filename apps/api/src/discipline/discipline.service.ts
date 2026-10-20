import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreateDisciplinaryMeasure,
  CreatedResponse,
  DisciplinaryMeasure,
} from '@registro/contracts';
import {
  disciplinaryMeasureNotes,
  disciplinaryMeasures,
  noteStudents,
  notes,
  type TenantTransaction,
} from '@registro/db';
import { checkDisciplinaryMeasure, newId } from '@registro/domain';
import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  classOfStudent,
  hasAnyRole,
  isAdmin,
  relationToStudent,
  requireAnyRole,
  teachesClass,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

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
    requireAnyRole(ctx, ADMIN_ROLES);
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

  forStudent(ctx: SchoolContext, studentId: string): Promise<DisciplinaryMeasure[]> {
    return this.actions.read(ctx, async (tx) => {
      await relationToStudent(tx, ctx, studentId, todayInItaly());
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
      return rows.map((r) => ({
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
    });
  }

  /** The administration, or the coordinator teaching in the student's class. */
  private async requireRecorder(
    tx: TenantTransaction,
    ctx: SchoolContext,
    classGroupId: string,
    date: string,
  ) {
    if (isAdmin(ctx)) return;
    if (
      hasAnyRole(ctx, ['class_coordinator']) &&
      (await teachesClass(tx, ctx.userId, classGroupId, date))
    )
      return;
    throw forbidden(
      'recorder_required',
      'Registra il provvedimento la presidenza, la segreteria o il coordinatore della classe.',
    );
  }

  /**
   * Linked notes are disciplinary notes of the student's class, not cancelled, written by the
   * day of the decision, about this student or the whole class.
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
    const fits = (note: (typeof rows)[number]) => {
      const about = links.filter((l) => l.noteId === note.id).map((l) => l.studentId);
      return (
        note.kind === 'disciplinary' &&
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
}
