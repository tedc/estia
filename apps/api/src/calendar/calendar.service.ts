import { Injectable } from '@nestjs/common';
import type {
  CalendarClosure,
  CalendarSettings,
  CancelRequest,
  ClassCalendar,
  CreateCalendarClosure,
  CreateCalendarExtraDay,
  CreatedResponse,
  LessonDates,
  SchoolCalendar,
} from '@registro/contracts';
import {
  calendarClosures,
  calendarExtraDays,
  campuses,
  classGroups,
  schools,
  schoolYears,
} from '@registro/db';
import {
  checkClosure,
  dayStatus,
  lessonDays,
  lessonDaysBetween,
  nationalHolidaysBetween,
  newId,
} from '@registro/domain';
import { asc, eq } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  PRESIDENZA_ROLES,
  requireAnyRole,
  requireClassReadAccess,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound } from '../common/api-errors';
import { dateRange } from '../common/dates';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { calendarSettings, lessonCalendar } from './school-calendar';

const REFUSALS = {
  dates_out_of_order: 'La fine non può precedere l’inizio.',
  outside_school_year: 'Le date devono stare nell’anno scolastico.',
  one_scope_only: 'Una chiusura vale per un plesso o per una classe, non per entrambi.',
} as const;

/**
 * The school calendar: lesson dates of the year, lesson weekdays, closures. Written by the
 * administration (settings by the presidenza); read by every member of the school.
 */
@Injectable()
export class CalendarService {
  constructor(private readonly actions: SchoolActions) {}

  updateSettings(ctx: SchoolContext, input: CalendarSettings): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await tx
        .update(schools)
        .set({
          lessonWeekdays: [...input.lessonWeekdays].sort(),
          annualMinutesBasis: input.annualMinutesBasis,
        })
        .where(eq(schools.id, ctx.schoolId));
      return {
        result: { id: ctx.schoolId },
        record: { action: 'school.calendar_settings', targetId: ctx.schoolId, details: input },
      };
    });
  }

  setLessonDates(
    ctx: SchoolContext,
    schoolYearId: string,
    input: LessonDates,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [year] = await tx.select().from(schoolYears).where(eq(schoolYears.id, schoolYearId));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      if (input.lessonsStartOn < year.startsOn || input.lessonsEndOn > year.endsOn)
        throw badRequest('outside_school_year', REFUSALS.outside_school_year);
      await tx
        .update(schoolYears)
        .set({ lessonsStartOn: input.lessonsStartOn, lessonsEndOn: input.lessonsEndOn })
        .where(eq(schoolYears.id, schoolYearId));
      return {
        result: { id: schoolYearId },
        record: {
          action: 'school_year.lesson_dates',
          targetId: schoolYearId,
          details: { ...input, before: [year.lessonsStartOn, year.lessonsEndOn] },
        },
      };
    });
  }

  createClosure(ctx: SchoolContext, input: CreateCalendarClosure): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('calendarClosure');
    return this.actions.write(ctx, async (tx) => {
      const [year] = await tx
        .select()
        .from(schoolYears)
        .where(eq(schoolYears.id, input.schoolYearId));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      const check = checkClosure(
        {
          startsOn: input.startsOn,
          endsOn: input.endsOn,
          campusId: input.campusId ?? null,
          classGroupId: input.classGroupId ?? null,
        },
        year,
      );
      if (!check.ok) throw badRequest(check.reason, REFUSALS[check.reason]);
      if (input.campusId) {
        const [campus] = await tx.select().from(campuses).where(eq(campuses.id, input.campusId));
        if (!campus) throw notFound('campus_not_found', 'Plesso inesistente.');
      }
      if (input.classGroupId) {
        const [cls] = await tx
          .select()
          .from(classGroups)
          .where(eq(classGroups.id, input.classGroupId));
        if (!cls || cls.schoolYearId !== input.schoolYearId)
          throw badRequest('class_not_in_year', 'La classe non è di quell’anno scolastico.');
      }
      await tx.insert(calendarClosures).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: input.schoolYearId,
        kind: input.kind,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        campusId: input.campusId ?? null,
        classGroupId: input.classGroupId ?? null,
        description: input.description,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'calendar_closure.create', targetId: id, details: { ...input } },
      };
    });
  }

  /** A day with lessons although not a lesson weekday: the office, inside the lesson dates. */
  createExtraDay(ctx: SchoolContext, input: CreateCalendarExtraDay): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('calendarExtraDay');
    return this.actions.write(ctx, async (tx) => {
      const [year] = await tx
        .select()
        .from(schoolYears)
        .where(eq(schoolYears.id, input.schoolYearId));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      if (input.date < year.startsOn || input.date > year.endsOn)
        throw badRequest('outside_year', 'La data è fuori dall’anno scolastico.');
      if (input.campusId && input.classGroupId)
        throw badRequest('closure_scope', 'Un plesso o una classe, non entrambi.');
      if (input.classGroupId) {
        const [cls] = await tx
          .select()
          .from(classGroups)
          .where(eq(classGroups.id, input.classGroupId));
        if (!cls || cls.schoolYearId !== input.schoolYearId)
          throw badRequest('class_not_in_year', 'La classe non è di quell’anno scolastico.');
      }
      await tx.insert(calendarExtraDays).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: input.schoolYearId,
        date: input.date,
        campusId: input.campusId ?? null,
        classGroupId: input.classGroupId ?? null,
        description: input.description,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'calendar_extra_day.create', targetId: id, details: { ...input } },
      };
    });
  }

  cancelExtraDay(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(calendarExtraDays).where(eq(calendarExtraDays.id, id));
      if (!row) throw notFound('calendar_extra_day_not_found', 'Giorno di lezione inesistente.');
      await tx
        .update(calendarExtraDays)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(calendarExtraDays.id, id));
      return {
        result: { id },
        record: { action: 'calendar_extra_day.cancel', targetId: id, details: input },
      };
    });
  }

  cancelClosure(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(calendarClosures).where(eq(calendarClosures.id, id));
      if (!row) throw notFound('calendar_closure_not_found', 'Chiusura inesistente.');
      await tx
        .update(calendarClosures)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(calendarClosures.id, id));
      return {
        result: { id },
        record: { action: 'calendar_closure.cancel', targetId: id, details: input },
      };
    });
  }

  /** The calendar of a year: any member of the school may read it. */
  schoolCalendar(ctx: SchoolContext, schoolYearId: string): Promise<SchoolCalendar> {
    return this.actions.read(ctx, async (tx) => {
      const calendar = await lessonCalendar(tx, schoolYearId);
      if (!calendar) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      const settings = await calendarSettings(tx);
      const rows = await tx
        .select()
        .from(calendarClosures)
        .where(eq(calendarClosures.schoolYearId, schoolYearId))
        .orderBy(asc(calendarClosures.startsOn));
      return {
        schoolYearId,
        lessonsStartOn: calendar.lessonsStartOn,
        lessonsEndOn: calendar.lessonsEndOn,
        lessonWeekdays: settings.lessonWeekdays,
        annualMinutesBasis: settings.annualMinutesBasis,
        nationalHolidays: nationalHolidaysBetween(calendar.yearStartsOn, calendar.yearEndsOn),
        closures: rows.map(closureOf),
        extraDays: (
          await tx
            .select()
            .from(calendarExtraDays)
            .where(eq(calendarExtraDays.schoolYearId, schoolYearId))
            .orderBy(asc(calendarExtraDays.date))
        ).map((d) => ({
          id: d.id,
          schoolYearId: d.schoolYearId,
          date: d.date,
          campusId: d.campusId,
          classGroupId: d.classGroupId,
          description: d.description,
          cancellation: cancellationOf(d),
        })),
        lessonDays: lessonDays(calendar).length,
      };
    });
  }

  /** Day by day, whether a class has lessons and why not; read like the class agenda. */
  classCalendar(
    ctx: SchoolContext,
    classGroupId: string,
    from?: string,
    to?: string,
  ): Promise<ClassCalendar> {
    return this.actions.read(ctx, async (tx) => {
      const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, classGroupId));
      if (!cls) throw notFound('class_not_found', 'Classe inesistente.');
      await requireClassReadAccess(tx, ctx, classGroupId, todayInItaly());
      const calendar = await lessonCalendar(tx, cls.schoolYearId, cls);
      if (!calendar) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      const range = dateRange(
        from ?? calendar.lessonsStartOn ?? calendar.yearStartsOn,
        to ?? calendar.lessonsEndOn ?? calendar.yearEndsOn,
      );
      const days = [];
      for (let d = range.from; d <= range.to; d = nextDay(d)) {
        const status = dayStatus(calendar, d);
        days.push(
          status.lessonDay
            ? { date: d, lessonDay: true, reason: null, name: null }
            : { date: d, lessonDay: false, reason: status.reason, name: status.name },
        );
      }
      return {
        classGroupId,
        from: range.from,
        to: range.to,
        lessonDays: lessonDaysBetween(calendar, range.from, range.to).length,
        days,
      };
    });
  }
}

function nextDay(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

function closureOf(row: typeof calendarClosures.$inferSelect): CalendarClosure {
  return {
    id: row.id,
    schoolYearId: row.schoolYearId,
    kind: row.kind,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    campusId: row.campusId,
    classGroupId: row.classGroupId,
    description: row.description,
    cancellation: cancellationOf(row),
  };
}
