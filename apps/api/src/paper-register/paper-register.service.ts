import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  ClassDaySheet,
  CreatedResponse,
  CreateLessonPaperSignature,
  DaySheetHour,
} from '@registro/contracts';
import {
  classDaySheets,
  classGroups,
  lessonPaperSignatures,
  lessonSignatures,
  lessons,
  memberships,
  teachings,
  timetableEntries,
} from '@registro/db';
import {
  checkLessonPaperSignature,
  entriesOn,
  hourProgress,
  newId,
  paperInUse,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { classDayStatus, requireOpenDay } from '../calendar/school-calendar';
import {
  ADMIN_ROLES,
  requireAnyRole,
  requireClassRegisterAccess,
  STAFF_ROLES,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { notFound, unprocessable } from '../common/api-errors';
import { requirePaperRecord } from '../common/paper-records';
import { enrolledOn } from '../presence/day-presence';
import { cancellationBy, type Tx } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { paperRegisterPolicyOf } from '../school-settings/criteria';

const PAPER_REFUSALS = {
  paper_not_used:
    'La scuola firma le ore solo nel registro: cambia la scelta in «Registro su carta» nei parametri.',
  already_marked: 'L’ora è già segnata come firmata sul foglio da questo docente.',
  future_day: 'Un foglio si registra dopo che è stato firmato: il giorno non è ancora arrivato.',
} as const;

const notSigned = () =>
  notFound('paper_signature_not_found', 'L’ora non è segnata come firmata sul foglio.');

/**
 * The class register on paper (HYB-11): the class's sheet of the day (hours, subjects, teachers,
 * students), «firmata sul foglio» recorded by the office for an hour, and the scan of the sheet.
 * A paper record counts as signed where the school takes paper; it never becomes the teacher's
 * signature, which can still be given in the register and wins.
 */
@Injectable()
export class PaperRegisterService {
  constructor(private readonly actions: SchoolActions) {}

  /** The sheet of a class for a day: who of the class register may read it, and the office. */
  daySheet(ctx: SchoolContext, classGroupId: string, date: string): Promise<ClassDaySheet> {
    return this.actions.read(ctx, async (tx) => {
      const cls = await classOf(tx, classGroupId);
      await requireClassRegisterAccess(tx, ctx, classGroupId, date);
      const channel = (await paperRegisterPolicyOf(tx)).lessonSignature;
      const hours = new Map<string, Omit<DaySheetHour, 'progress'>>();
      const keyOf = (slot: number, teacherId: string) => `${slot}|${teacherId}`;
      const blank = (slot: number, subjectId: string, teacherId: string, inTimetable: boolean) => ({
        slot,
        subjectId,
        teacherId,
        lessonId: null,
        topic: null,
        inTimetable,
        registerSignedAt: null,
        paperSignature: null,
      });

      if ((await classDayStatus(tx, cls, date)).lessonDay) {
        const entries = await tx
          .select({ entry: timetableEntries, post: teachings })
          .from(timetableEntries)
          .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
          .where(eq(timetableEntries.classGroupId, classGroupId));
        const today = entriesOn(
          entries.map((e) => ({ ...e.entry, post: e.post })),
          date,
        );
        for (const e of today)
          hours.set(
            keyOf(e.slot, e.post.teacherId),
            blank(e.slot, e.post.subjectId, e.post.teacherId, true),
          );
      }

      const dayLessons = await tx
        .select()
        .from(lessons)
        .where(
          and(
            eq(lessons.classGroupId, classGroupId),
            eq(lessons.date, date),
            isNull(lessons.cancelledAt),
          ),
        )
        .orderBy(asc(lessons.slot));
      const signatures = dayLessons.length
        ? await tx
            .select()
            .from(lessonSignatures)
            .where(
              and(
                inArray(
                  lessonSignatures.lessonId,
                  dayLessons.map((l) => l.id),
                ),
                isNull(lessonSignatures.cancelledAt),
              ),
            )
        : [];
      for (const lesson of dayLessons) {
        // The timetable's hour of that subject gets the lesson's topic, whoever signed it.
        for (const hour of hours.values())
          if (hour.slot === lesson.slot && hour.subjectId === lesson.subjectId && !hour.lessonId)
            Object.assign(hour, { lessonId: lesson.id, topic: lesson.topic });
        for (const s of signatures.filter((x) => x.lessonId === lesson.id)) {
          const key = keyOf(lesson.slot, s.teacherId);
          const hour = hours.get(key) ?? blank(lesson.slot, lesson.subjectId, s.teacherId, false);
          hours.set(key, {
            ...hour,
            lessonId: hour.lessonId ?? lesson.id,
            topic: hour.topic ?? lesson.topic,
            registerSignedAt: s.signedAt.toISOString(),
          });
        }
      }

      const papers = await tx
        .select()
        .from(lessonPaperSignatures)
        .where(
          and(
            eq(lessonPaperSignatures.classGroupId, classGroupId),
            eq(lessonPaperSignatures.date, date),
            isNull(lessonPaperSignatures.cancelledAt),
          ),
        );
      for (const p of papers) {
        const key = keyOf(p.slot, p.teacherId);
        const hour = hours.get(key) ?? blank(p.slot, p.subjectId, p.teacherId, false);
        hours.set(key, {
          ...hour,
          paperSignature: {
            id: p.id,
            recordedAt: p.createdAt.toISOString(),
            recordedBy: p.recordedBy,
          },
        });
      }

      const [sheet] = await tx
        .select({ id: classDaySheets.id })
        .from(classDaySheets)
        .where(and(eq(classDaySheets.classGroupId, classGroupId), eq(classDaySheets.date, date)));
      const students = await enrolledOn(tx, classGroupId, date);
      return {
        classGroupId,
        date,
        channel,
        signatures: paperInUse(channel),
        sheetId: sheet?.id ?? null,
        hours: [...hours.values()]
          .sort((a, b) => a.slot - b.slot || a.teacherId.localeCompare(b.teacherId))
          .map((h) => ({
            ...h,
            progress: hourProgress(
              {
                registerSignedAt: h.registerSignedAt,
                paperSignedAt: h.paperSignature?.recordedAt ?? null,
              },
              channel,
            ),
          })),
        students: students.map((s) => ({
          studentId: s.id,
          givenName: s.givenName,
          familyName: s.familyName,
        })),
      };
    });
  }

  /**
   * «Firmata sul foglio»: the office or the vicepresidenza records that a teacher signed an hour
   * on the class's sheet. Where the school takes paper, for a day already come, once per hour and
   * teacher until cancelled. Who recorded it and when are the row and the audit log.
   */
  markPaperSigned(
    ctx: SchoolContext,
    classGroupId: string,
    input: CreateLessonPaperSignature,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await classOf(tx, classGroupId);
      await requireOpenDay(tx, classGroupId, input.date);
      const staff = await tx
        .select({ role: memberships.role })
        .from(memberships)
        .where(
          and(
            eq(memberships.userId, input.teacherId),
            or(isNull(memberships.startsOn), lte(memberships.startsOn, input.date)),
            or(isNull(memberships.endsOn), gte(memberships.endsOn, input.date)),
          ),
        );
      if (!staff.some((m) => STAFF_ROLES.includes(m.role)))
        throw unprocessable(
          'not_staff',
          'La persona indicata non è nel personale della scuola in quel giorno.',
        );
      const [standing] = await tx
        .select({ id: lessonPaperSignatures.id })
        .from(lessonPaperSignatures)
        .where(
          and(
            eq(lessonPaperSignatures.classGroupId, classGroupId),
            eq(lessonPaperSignatures.date, input.date),
            eq(lessonPaperSignatures.slot, input.slot),
            eq(lessonPaperSignatures.teacherId, input.teacherId),
            isNull(lessonPaperSignatures.cancelledAt),
          ),
        );
      requirePaperRecord(
        checkLessonPaperSignature((await paperRegisterPolicyOf(tx)).lessonSignature, {
          date: input.date,
          today: todayInItaly(),
          marked: standing !== undefined,
        }),
        PAPER_REFUSALS,
      );
      const id = newId('lessonPaperSignature');
      // A second standing record is refused by a unique index too (409).
      await tx.insert(lessonPaperSignatures).values({
        id,
        schoolId: ctx.schoolId,
        classGroupId,
        ...input,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'lesson.paper_sign',
          targetId: id,
          details: { classGroupId, ...input },
        },
      };
    });
  }

  /** The record was wrong: cancelled with a reason, never deleted. */
  cancelPaperSigned(
    ctx: SchoolContext,
    id: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select({ id: lessonPaperSignatures.id, cancelledAt: lessonPaperSignatures.cancelledAt })
        .from(lessonPaperSignatures)
        .where(eq(lessonPaperSignatures.id, id));
      if (!row || row.cancelledAt) throw notSigned();
      await tx
        .update(lessonPaperSignatures)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(lessonPaperSignatures.id, id));
      return {
        result: { id },
        record: { action: 'lesson.paper_sign_cancel', targetId: id, details: input },
      };
    });
  }

  /** The class's sheet of a day, made once, to attach its signed scan: the same id again. */
  openSheet(ctx: SchoolContext, classGroupId: string, date: string): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await classOf(tx, classGroupId);
      const [row] = await tx
        .select({ id: classDaySheets.id })
        .from(classDaySheets)
        .where(and(eq(classDaySheets.classGroupId, classGroupId), eq(classDaySheets.date, date)));
      const id = row?.id ?? newId('classDaySheet');
      if (!row)
        await tx
          .insert(classDaySheets)
          .values({ id, schoolId: ctx.schoolId, classGroupId, date, createdBy: ctx.userId });
      return {
        result: { id },
        record: { action: 'class_day_sheet.open', targetId: id, details: { classGroupId, date } },
      };
    });
  }
}

async function classOf(tx: Tx, classGroupId: string) {
  const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, classGroupId));
  if (!cls) throw notFound('class_not_found', 'Classe inesistente.');
  return cls;
}
