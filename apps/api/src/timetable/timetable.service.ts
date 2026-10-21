import { Injectable } from '@nestjs/common';
import type {
  ClassTimetable,
  CreatedResponse,
  CreateSlotTime,
  CreateTimetableEntry,
  EndTimetableEntry,
  MyTimetable,
  SlotTime,
} from '@registro/contracts';
import {
  classGroups,
  schoolYears,
  slotTimes,
  subjects,
  teachings,
  timetableEntries,
  users,
} from '@registro/db';
import {
  formatClock,
  isValidOn,
  newId,
  parseClock,
  rangesOverlap,
  weeklyMinutes,
} from '@registro/domain';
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

  /** A slot of the bell schedule; the same slot cannot have two times on the same day. */
  createSlotTime(ctx: SchoolContext, input: CreateSlotTime): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('slotTime');
    return this.actions.write(ctx, async (tx) => {
      const range = { validFrom: input.validFrom, validTo: input.validTo ?? null };
      const same = await tx.select().from(slotTimes).where(eq(slotTimes.slot, input.slot));
      const campusId = input.campusId ?? null;
      if (same.some((r) => r.campusId === campusId && rangesOverlap(r, range)))
        throw unprocessable('slot_time_exists', 'Quell’ora ha già un orario in quelle date.');
      await tx.insert(slotTimes).values({
        id,
        schoolId: ctx.schoolId,
        slot: input.slot,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        campusId,
        ...range,
      });
      return {
        result: { id },
        record: { action: 'slot_time.create', targetId: id, details: { slot: input.slot } },
      };
    });
  }

  endSlotTime(ctx: SchoolContext, id: string, input: EndTimetableEntry): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(slotTimes).where(eq(slotTimes.id, id));
      if (!row) throw notFound('slot_time_not_found', 'Orario dell’ora inesistente.');
      if (input.validTo < row.validFrom)
        throw badRequest('invalid_range', 'La fine non può precedere l’inizio.');
      await tx.update(slotTimes).set({ validTo: input.validTo }).where(eq(slotTimes.id, id));
      return {
        result: { id },
        record: { action: 'slot_time.end', targetId: id, details: input },
      };
    });
  }

  /** The bell schedule valid on `on`: every member of the school may read it. */
  slotTimesOn(ctx: SchoolContext, on: string, campusId?: string): Promise<SlotTime[]> {
    return this.actions.read(ctx, async (tx) => {
      const rows = (await tx.select().from(slotTimes).orderBy(asc(slotTimes.slot))).filter((r) =>
        isValidOn(r, on),
      );
      // A plesso's own times replace the school's, slot by slot.
      const own = new Set(
        rows.filter((r) => campusId && r.campusId === campusId).map((r) => r.slot),
      );
      return rows
        .filter((r) =>
          campusId
            ? r.campusId === campusId || (r.campusId === null && !own.has(r.slot))
            : r.campusId === null,
        )
        .map((r) => ({
          id: r.id,
          slot: r.slot,
          startsAt: formatClock(parseClock(r.startsAt) as number),
          endsAt: formatClock(parseClock(r.endsAt) as number),
          validFrom: r.validFrom,
          validTo: r.validTo,
          campusId: r.campusId,
        }));
    });
  }

  /** The teacher's own entries in every class, valid on `on`: one call instead of one per class. */
  myTimetable(ctx: SchoolContext, on: string): Promise<MyTimetable> {
    return this.actions.read(ctx, async (tx) => {
      requireAnyRole(ctx, ['teacher', 'class_coordinator']);
      const rows = await tx
        .select({
          entry: timetableEntries,
          subjectId: subjects.id,
          subjectName: subjects.name,
          teacherName: users.displayName,
          level: classGroups.level,
          section: classGroups.section,
        })
        .from(timetableEntries)
        .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
        .innerJoin(subjects, eq(subjects.id, teachings.subjectId))
        .innerJoin(users, eq(users.id, teachings.teacherId))
        .innerJoin(classGroups, eq(classGroups.id, timetableEntries.classGroupId))
        .where(eq(teachings.teacherId, ctx.userId))
        .orderBy(asc(timetableEntries.weekday), asc(timetableEntries.slot));
      const valid = rows.filter((r) => isValidOn(r.entry, on));
      return {
        on,
        entries: valid.map((r) => ({
          id: r.entry.id,
          classGroupId: r.entry.classGroupId,
          className: `${r.level}ª ${r.section}`,
          teachingId: r.entry.teachingId,
          subjectId: r.subjectId,
          subjectName: r.subjectName,
          teacherId: ctx.userId,
          teacherName: r.teacherName,
          weekday: r.entry.weekday,
          slot: r.entry.slot,
          durationMinutes: r.entry.durationMinutes,
          validFrom: r.entry.validFrom,
          validTo: r.entry.validTo,
        })),
        weeklyMinutes: weeklyMinutes(valid.map((r) => r.entry)),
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
