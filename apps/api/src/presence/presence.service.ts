import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  CreateOutOfClass,
  OutOfClass,
  RollCall,
  StudyGroupRollCall,
} from '@registro/contracts';
import {
  attendanceEvents,
  classGroups,
  enrollments,
  outOfClassActivities,
  students,
  studyGroupMembers,
  studyGroups,
  teachings,
} from '@registro/db';
import { newId, presenceAt } from '@registro/domain';
import { and, asc, eq, gte, isNull, lte, or } from 'drizzle-orm';
import { requireOpenDay } from '../calendar/school-calendar';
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
      await requireOpenDay(tx, classGroupId, input.date);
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

  /**
   * The roll call of a study group in one hour, for its teacher (a teaching post on the group)
   * or the administration: the alternative activity to religion gathers students of several
   * classes, each with the presence of their own class that day (REG-5).
   */
  groupRollCall(
    ctx: SchoolContext,
    studyGroupId: string,
    date: string,
    slot: number,
  ): Promise<StudyGroupRollCall> {
    return this.actions.read(ctx, async (tx) => {
      const [group] = await tx.select().from(studyGroups).where(eq(studyGroups.id, studyGroupId));
      if (!group) throw notFound('study_group_not_found', 'Gruppo inesistente.');
      if (!isAdmin(ctx)) {
        const [post] = await tx
          .select({ id: teachings.id })
          .from(teachings)
          .where(
            and(
              eq(teachings.studyGroupId, studyGroupId),
              eq(teachings.teacherId, ctx.userId),
              or(isNull(teachings.startsOn), lte(teachings.startsOn, date)),
              or(isNull(teachings.endsOn), gte(teachings.endsOn, date)),
            ),
          )
          .limit(1);
        if (!post) throw forbidden('not_your_group', 'L’appello del gruppo è del suo docente.');
      }
      const members = await tx
        .select({
          studentId: students.id,
          givenName: students.givenName,
          familyName: students.familyName,
          classGroupId: classGroups.id,
          level: classGroups.level,
          section: classGroups.section,
        })
        .from(studyGroupMembers)
        .innerJoin(enrollments, eq(enrollments.id, studyGroupMembers.enrollmentId))
        .innerJoin(students, eq(students.id, enrollments.studentId))
        .innerJoin(classGroups, eq(classGroups.id, enrollments.classGroupId))
        .where(
          and(
            eq(studyGroupMembers.studyGroupId, studyGroupId),
            lte(enrollments.startsOn, date),
            or(isNull(enrollments.endsOn), gte(enrollments.endsOn, date)),
          ),
        )
        .orderBy(asc(students.familyName), asc(students.givenName));
      const inputs = new Map<string, Awaited<ReturnType<typeof presenceInputs>>>();
      for (const classGroupId of new Set(members.map((m) => m.classGroupId)))
        inputs.set(
          classGroupId,
          await presenceInputs(
            tx,
            classGroupId,
            members.filter((m) => m.classGroupId === classGroupId).map((m) => m.studentId),
            date,
          ),
        );
      return {
        studyGroupId,
        name: group.name,
        kind: group.kind,
        date,
        slot,
        students: members.map((m) => {
          const acts = inputs.get(m.classGroupId)?.get(m.studentId);
          // In the group's own hour the student is where the group is: never «not attending».
          const presence = acts
            ? presenceAt(acts, { slot, clock: null, religionHour: false })
            : { status: 'present' as const };
          return {
            studentId: m.studentId,
            givenName: m.givenName,
            familyName: m.familyName,
            classGroupId: m.classGroupId,
            className: `${m.level}ª ${m.section}`,
            status: presence.status,
            activity: presence.status === 'out_of_class' ? presence.activity : null,
            religionChoice: null,
            exemptions: acts?.exemptions ?? [],
            permissions: acts?.permissions ?? [],
          };
        }),
      };
    });
  }
}
