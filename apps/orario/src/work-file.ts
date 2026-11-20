import { SCHOOL_PROFILES } from '@registro/domain/src/timetable-solver';
import { WISH_KINDS } from '@registro/domain/src/timetable-wishes';
import {
  emptyWorkbook,
  type TimetableWorkbook,
  WORKBOOK_POST_KINDS,
} from '@registro/domain/src/timetable-workbook';
import { z } from 'zod';

/**
 * The shape of a work of «Orario» in its file (version 2): checked when a file or the browser's
 * copy is opened, so a damaged or hand-edited file is refused with its reason, never half read.
 * The rules of the data are in packages/domain (`workbookProblems`), the same for every work, and
 * so are the kinds (profiles, wishes, posts): a kind added there opens here without a change.
 */
const Id = z.string().min(1).max(80);
const Name = z.string().max(120);
const Day = z.number().int().min(1).max(6);
const Slot = z.number().int().min(1).max(12);
const Hour = z.object({ day: Day, slot: Slot });
const Small = (max: number) => z.number().int().min(0).max(max).nullable();

export const WorkbookSchema = z.object({
  title: z.string().max(200),
  settings: z.object({
    days: z.array(Day).max(6),
    morningSlots: z.number().int().min(1).max(8),
    afternoonDays: z.array(Day).max(6),
    afternoonSlots: z.number().int().min(0).max(6),
    profile: z.enum(SCHOOL_PROFILES),
    acceptsWishes: z.boolean(),
    wishKinds: z.array(z.enum(WISH_KINDS)).max(WISH_KINDS.length),
    weights: z
      .object({
        gap: z.number().min(0).max(1000),
        block: z.number().min(0).max(1000),
        repeat: z.number().min(0).max(1000),
        wish: z.number().min(0).max(1000),
        uneven: z.number().min(0).max(1000),
      })
      .partial()
      .nullable(),
    campusTravelSlots: Small(4),
  }),
  campuses: z.array(z.object({ id: Id, name: Name })).max(50),
  classes: z
    .array(z.object({ id: Id, name: Name, campusId: Id.nullable(), maxPerDay: Small(12) }))
    .max(300),
  subjects: z.array(z.object({ id: Id, name: Name })).max(300),
  teachers: z
    .array(
      z.object({
        id: Id,
        name: Name,
        email: z.string().max(200).nullable(),
        unavailable: z.array(Hour).max(72),
        daysOff: z.array(Day).max(6),
        maxPerDay: Small(12),
        maxGapsPerDay: Small(6),
        freeDayAmong: z.array(Day).max(6),
        startFrom: Slot.nullable(),
        endBy: Slot.nullable(),
      }),
    )
    .max(500),
  rooms: z
    .array(z.object({ id: Id, name: Name, kind: z.string().max(60), campusId: Id.nullable() }))
    .max(200),
  posts: z
    .array(
      z.object({
        id: Id,
        kind: z.enum(WORKBOOK_POST_KINDS),
        classId: Id,
        subjectId: Id,
        teacherId: Id,
        group: z.string().max(80).nullable(),
        weeklyHours: z.number().int().min(1).max(40),
        blockSize: z.number().int().min(1).max(3).nullable(),
        maxPerDay: z.number().int().min(1).max(8).nullable(),
        roomIds: z.array(Id).max(20),
      }),
    )
    .max(3000),
  parallelSets: z.array(z.object({ id: Id, name: Name, postIds: z.array(Id).max(60) })).max(200),
  timetable: z
    .object({
      seed: z.number().int().min(0),
      iterations: z.number().int().min(0),
      hours: z
        .array(
          z.object({
            posts: z.array(Id).min(1).max(20),
            day: Day,
            slot: Slot,
            roomId: Id.nullable(),
          }),
        )
        .max(20000),
      locked: z.array(z.object({ classId: Id, day: Day, slot: Slot })).max(20000),
      generatedAt: z.string().max(40),
      edited: z.boolean(),
    })
    .nullable(),
  register: z.object({ schoolYearId: Id }).nullable(),
});

/** The work of the current version, or null when it is not one. */
export function parseWorkbook(data: unknown): TimetableWorkbook | null {
  const parsed = WorkbookSchema.safeParse(data);
  return parsed.success ? (parsed.data as TimetableWorkbook) : null;
}

/** Version 1 (TOOL-0) had only the title: it opens as an empty work with that title. */
export function migrateWorkbook(data: unknown, fromVersion: number): unknown {
  if (fromVersion === 1) {
    const title =
      data && typeof data === 'object' && typeof (data as { title?: unknown }).title === 'string'
        ? (data as { title: string }).title
        : '';
    return { ...emptyWorkbook(), title };
  }
  return data;
}
