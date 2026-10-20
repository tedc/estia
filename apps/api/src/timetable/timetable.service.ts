import { Injectable } from '@nestjs/common';
import type {
  ClassTimetable,
  CreatedResponse,
  CreateTimetableEntry,
  EndTimetableEntry,
} from '@registro/contracts';
import {
  classGroups,
  schoolYears,
  subjects,
  teachings,
  timetableEntries,
  users,
} from '@registro/db';
import { isValidOn, newId, rangesOverlap, weeklyMinutes } from '@registro/domain';
import { and, asc, eq } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  requireAnyRole,
  requireClassReadAccess,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';
import { annualMinutesOf } from '../students/validity';

/** The weekly timetable: managed by the administration, read by the class and its families. */
@Injectable()
export class TimetableService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateTimetableEntry): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('timetableEntry');
    return this.actions.write(ctx, async (tx) => {
      const [post] = await tx
        .select({ teaching: teachings, year: schoolYears })
        .from(teachings)
        .innerJoin(schoolYears, eq(schoolYears.id, teachings.schoolYearId))
        .where(eq(teachings.id, input.teachingId));
      if (!post) throw notFound('teaching_not_found', 'Cattedra inesistente.');
      const range = { validFrom: input.validFrom, validTo: input.validTo ?? null };
      if (
        range.validFrom < post.year.startsOn ||
        (range.validTo ?? post.year.endsOn) > post.year.endsOn
      )
        throw badRequest('outside_school_year', 'L’orario deve stare dentro l’anno scolastico.');

      // The same teacher cannot be in two places in the same hour.
      const sameHour = await tx
        .select({ entry: timetableEntries })
        .from(timetableEntries)
        .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
        .where(
          and(
            eq(teachings.teacherId, post.teaching.teacherId),
            eq(timetableEntries.weekday, input.weekday),
            eq(timetableEntries.slot, input.slot),
          ),
        );
      const clash = sameHour.find((r) => rangesOverlap(r.entry, range));
      if (clash) {
        throw unprocessable(
          clash.entry.teachingId === input.teachingId
            ? 'timetable_entry_exists'
            : 'teacher_double_booked',
          clash.entry.teachingId === input.teachingId
            ? 'Questa cattedra ha già quell’ora nell’orario.'
            : 'Il docente ha già un’altra classe in quell’ora.',
        );
      }
      await tx.insert(timetableEntries).values({
        id,
        schoolId: ctx.schoolId,
        classGroupId: post.teaching.classGroupId,
        teachingId: input.teachingId,
        weekday: input.weekday,
        slot: input.slot,
        durationMinutes: input.durationMinutes,
        ...range,
      });
      return {
        result: { id },
        record: {
          action: 'timetable.create',
          targetId: id,
          details: {
            classGroupId: post.teaching.classGroupId,
            weekday: input.weekday,
            slot: input.slot,
          },
        },
      };
    });
  }

  /** Ends an entry (only earlier, never later: the database refuses rewriting the past). */
  end(ctx: SchoolContext, entryId: string, input: EndTimetableEntry): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [entry] = await tx
        .select()
        .from(timetableEntries)
        .where(eq(timetableEntries.id, entryId));
      if (!entry) throw notFound('timetable_entry_not_found', 'Ora dell’orario inesistente.');
      if (input.validTo < entry.validFrom)
        throw badRequest('invalid_range', 'La fine non può precedere l’inizio.');
      await tx
        .update(timetableEntries)
        .set({ validTo: input.validTo })
        .where(eq(timetableEntries.id, entryId));
      return {
        result: { id: entryId },
        record: { action: 'timetable.end', targetId: entryId, details: input },
      };
    });
  }

  classTimetable(ctx: SchoolContext, classGroupId: string, on: string): Promise<ClassTimetable> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassReadAccess(tx, ctx, classGroupId, todayInItaly());
      const [classGroup] = await tx
        .select()
        .from(classGroups)
        .where(eq(classGroups.id, classGroupId));
      if (!classGroup) throw notFound('class_not_found', 'Classe inesistente.');
      const rows = await tx
        .select({
          entry: timetableEntries,
          subjectId: subjects.id,
          subjectName: subjects.name,
          teacherId: users.id,
          teacherName: users.displayName,
        })
        .from(timetableEntries)
        .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
        .innerJoin(subjects, eq(subjects.id, teachings.subjectId))
        .innerJoin(users, eq(users.id, teachings.teacherId))
        .where(eq(timetableEntries.classGroupId, classGroupId))
        .orderBy(asc(timetableEntries.weekday), asc(timetableEntries.slot));
      const valid = rows.filter((r) => isValidOn(r.entry, on));
      const annual = await annualMinutesOf(tx, classGroup, on);
      return {
        classGroupId,
        on,
        entries: valid.map((r) => ({
          id: r.entry.id,
          classGroupId: r.entry.classGroupId,
          teachingId: r.entry.teachingId,
          subjectId: r.subjectId,
          subjectName: r.subjectName,
          teacherId: r.teacherId,
          teacherName: r.teacherName,
          weekday: r.entry.weekday,
          slot: r.entry.slot,
          durationMinutes: r.entry.durationMinutes,
          validFrom: r.entry.validFrom,
          validTo: r.entry.validTo,
        })),
        weeklyMinutes: weeklyMinutes(valid.map((r) => r.entry)),
        annualMinutes: annual.minutes,
        annualMinutesSource: annual.source,
      };
    });
  }
}
