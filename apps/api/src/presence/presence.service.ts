import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  CreateOutOfClass,
  OutOfClass,
  RollCall,
} from '@registro/contracts';
import { attendanceEvents, enrollments, outOfClassActivities } from '@registro/db';
import { newId, presenceAt } from '@registro/domain';
import { and, asc, eq, gte, isNull, lte } from 'drizzle-orm';
import { classOfStudent, isAdmin, requireClassRegisterAccess } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { enrolledOn, isReligionHour, presenceInputs } from './day-presence';

/**
 * Where the students of a class are, hour by hour: activities out of the classroom (present for
 * the register) and the roll call of an hour, built from the acts of the day.
 */
@Injectable()
export class PresenceService {
  constructor(private readonly actions: SchoolActions) {}

  createOutOfClass(ctx: SchoolContext, input: CreateOutOfClass): Promise<CreatedResponse> {
    const id = newId('outOfClass');
    return this.actions.write(ctx, async (tx) => {
      const classGroupId = await classOfStudent(tx, input.studentId, input.date);
      if (!classGroupId)
        throw badRequest(
          'student_not_enrolled',
          'Lo studente non è iscritto a una classe in quella data.',
        );
      await requireClassRegisterAccess(tx, ctx, classGroupId, input.date);
      const absent = await tx
        .select({ id: attendanceEvents.id })
        .from(attendanceEvents)
        .where(
          and(
            eq(attendanceEvents.studentId, input.studentId),
            eq(attendanceEvents.date, input.date),
            eq(attendanceEvents.kind, 'absence'),
            isNull(attendanceEvents.cancelledAt),
          ),
        )
        .limit(1);
      if (absent.length > 0)
        throw unprocessable('student_absent', 'Lo studente risulta assente in quel giorno.');
      await tx.insert(outOfClassActivities).values({
        id,
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        date: input.date,
        fromSlot: input.fromSlot,
        toSlot: input.toSlot,
        kind: input.kind,
        note: input.note ?? null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'out_of_class.create',
          targetId: id,
          details: { studentId: input.studentId, kind: input.kind },
        },
      };
    });
  }

  cancelOutOfClass(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(outOfClassActivities)
        .where(eq(outOfClassActivities.id, id));
      if (!row) throw notFound('out_of_class_not_found', 'Attività inesistente.');
      if (!isAdmin(ctx) && row.recordedBy !== ctx.userId)
        throw forbidden(
          'not_your_record',
          'Può annullare solo chi l’ha registrata o la presidenza.',
        );
      await tx
        .update(outOfClassActivities)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(outOfClassActivities.id, id));
      return {
        result: { id },
        record: { action: 'out_of_class.cancel', targetId: id, details: input },
      };
    });
  }

  listOutOfClass(
    ctx: SchoolContext,
    classGroupId: string,
    from: string,
    to: string,
  ): Promise<OutOfClass[]> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, classGroupId, to);
      const rows = await tx
        .select({ activity: outOfClassActivities })
        .from(outOfClassActivities)
        .innerJoin(
          enrollments,
          and(
            eq(enrollments.studentId, outOfClassActivities.studentId),
            eq(enrollments.classGroupId, classGroupId),
          ),
        )
        .where(and(gte(outOfClassActivities.date, from), lte(outOfClassActivities.date, to)))
        .orderBy(asc(outOfClassActivities.date), asc(outOfClassActivities.fromSlot));
      return rows.map(({ activity: r }) => ({
        id: r.id,
        studentId: r.studentId,
        date: r.date,
        fromSlot: r.fromSlot,
        toSlot: r.toSlot,
        kind: r.kind,
        note: r.note,
        recordedBy: r.recordedBy,
        cancellation: cancellationOf(r),
      }));
    });
  }

  /** The roll call of one hour: every student enrolled that day and where they are. */
  rollCall(
    ctx: SchoolContext,
    classGroupId: string,
    date: string,
    slot: number,
  ): Promise<RollCall> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, classGroupId, date);
      const enrolled = await enrolledOn(tx, classGroupId, date);
      const inputs = await presenceInputs(
        tx,
        classGroupId,
        enrolled.map((s) => s.id),
        date,
      );
      const religionHour = await isReligionHour(tx, classGroupId, date, slot);
      return {
        classGroupId,
        date,
        slot,
        religionHour,
        students: enrolled.map((student) => {
          const acts = inputs.get(student.id);
          const presence = acts
            ? presenceAt(acts, { slot, clock: null, religionHour })
            : { status: 'present' as const };
          return {
            studentId: student.id,
            givenName: student.givenName,
            familyName: student.familyName,
            status: presence.status,
            activity: presence.status === 'out_of_class' ? presence.activity : null,
            religionChoice: presence.status === 'not_attending_religion' ? presence.choice : null,
            exemptions: acts?.exemptions ?? [],
            permissions: acts?.permissions ?? [],
          };
        }),
      };
    });
  }
}
