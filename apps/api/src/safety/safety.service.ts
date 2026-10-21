import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  CreateHealthNote,
  EvacuationList,
  HealthNote,
} from '@registro/contracts';
import { studentHealthNotes, type TenantTransaction } from '@registro/db';
import { expectedInRoom, newId, parseClock, slotAtMoment } from '@registro/domain';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  relationToStudent,
  requireAnyRole,
  requireClassRegisterAccess,
  requireSpecialData,
  specialRelation,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { enrolledOn, isReligionHour, presenceInputs } from '../presence/day-presence';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { bellTimesOn, campusOfClass } from '../timetable/day-hours';

/**
 * Safety: the evacuation list of a room at a moment, and the health notes the class teachers must
 * know (restricted, every read audited).
 */
@Injectable()
export class SafetyService {
  constructor(private readonly actions: SchoolActions) {}

  /**
   * Who is expected in the room: enrolled, minus absent, not yet entered, exited, out of class
   * and, in a religion hour, who does not attend it. At `time` (clock-exact) or in `slot`.
   */
  evacuationList(
    ctx: SchoolContext,
    classGroupId: string,
    date: string,
    time: string | null,
    slot: number | null,
  ): Promise<EvacuationList> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, classGroupId, date);
      const clock = time === null ? null : (parseClock(time) as number);
      let hour = slot;
      if (hour === null) {
        const bells = await bellTimesOn(tx, date, await campusOfClass(tx, classGroupId));
        if (clock === null || bells.length === 0)
          throw badRequest(
            'slot_required',
            'Indica l’ora di lezione: la scuola non ha l’orario delle ore per ricavarla.',
          );
        hour = slotAtMoment(clock, bells);
        if (hour === null)
          throw unprocessable('outside_school_hours', 'A quell’ora la classe non è a lezione.');
      }
      const enrolled = await enrolledOn(tx, classGroupId, date);
      const inputs = await presenceInputs(
        tx,
        classGroupId,
        enrolled.map((s) => s.id),
        date,
      );
      const religionHour = await isReligionHour(tx, classGroupId, date, hour);
      const { expected, away } = expectedInRoom(enrolled, inputs, {
        slot: hour,
        clock,
        religionHour,
      });
      // In an emergency who leads the class must know a note exists, not what it says.
      const noted = new Set(
        enrolled.length
          ? (
              await tx
                .select({ studentId: studentHealthNotes.studentId })
                .from(studentHealthNotes)
                .where(
                  and(
                    inArray(
                      studentHealthNotes.studentId,
                      enrolled.map((s) => s.id),
                    ),
                    isNull(studentHealthNotes.cancelledAt),
                  ),
                )
            ).map((n) => n.studentId)
          : [],
      );
      const person = (s: (typeof enrolled)[number]) => ({
        studentId: s.id,
        givenName: s.givenName,
        familyName: s.familyName,
        hasHealthNote: noted.has(s.id),
      });
      return {
        classGroupId,
        date,
        slot: hour,
        time,
        religionHour,
        expected: expected.map(person),
        away: away.map((a) => ({ ...person(a.student), status: a.presence.status })),
      };
    });
  }

  createHealthNote(
    ctx: SchoolContext,
    studentId: string,
    input: CreateHealthNote,
  ): Promise<CreatedResponse> {
    requireSpecialData(ctx);
    const id = newId('healthNote');
    return this.actions.write(ctx, async (tx) => {
      await tx.insert(studentHealthNotes).values({
        id,
        schoolId: ctx.schoolId,
        studentId,
        kind: input.kind,
        text: input.text,
        recordedBy: ctx.userId,
      });
      // Never the text in the audit log: it is health data.
      return {
        result: { id },
        record: { action: 'health_note.create', targetId: id, details: { studentId } },
      };
    });
  }

  cancelHealthNote(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireSpecialData(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select({ id: studentHealthNotes.id })
        .from(studentHealthNotes)
        .where(eq(studentHealthNotes.id, id));
      if (!row) throw notFound('health_note_not_found', 'Nota inesistente.');
      await tx
        .update(studentHealthNotes)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(studentHealthNotes.id, id));
      return {
        result: { id },
        record: { action: 'health_note.cancel', targetId: id, details: input },
      };
    });
  }

  /** Read through `write`: every read leaves a row in `audit_log`, without the content. */
  healthNotes(ctx: SchoolContext, studentId: string): Promise<HealthNote[]> {
    const refusal = { action: 'health_note.read_refused', targetId: studentId };
    return this.actions.recordingRefusal(ctx, refusal, () => this.readHealthNotes(ctx, studentId));
  }

  private readHealthNotes(ctx: SchoolContext, studentId: string): Promise<HealthNote[]> {
    return this.actions.write(ctx, async (tx) => {
      await this.requireHealthAccess(tx, ctx, studentId);
      const rows = await tx
        .select()
        .from(studentHealthNotes)
        .where(eq(studentHealthNotes.studentId, studentId))
        .orderBy(asc(studentHealthNotes.createdAt));
      return {
        result: rows.map((r) => ({
          id: r.id,
          studentId: r.studentId,
          kind: r.kind,
          text: r.text,
          recordedBy: r.recordedBy,
          createdAt: r.createdAt.toISOString(),
          cancellation: cancellationOf(r),
        })),
        record: {
          action: 'health_note.read',
          targetId: studentId,
          details: { count: rows.length },
        },
      };
    });
  }

  /** The administration and the student's class teachers; not families, not other teachers. */
  private async requireHealthAccess(tx: TenantTransaction, ctx: SchoolContext, studentId: string) {
    const relation = await specialRelation(tx, ctx, studentId, todayInItaly());
    if (relation !== 'admin' && relation !== 'teacher')
      throw forbidden(
        'health_access_denied',
        'Le note sanitarie sono riservate ai docenti della classe.',
      );
  }
}
