import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';
import { PaperSignatureSchema, SubstitutionProgressSchema } from './register';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const STAFF_ABSENCE_KINDS = [
  'illness',
  'leave',
  'short_permit',
  'training',
  'strike',
  'union',
  'other',
] as const;
export const HOUR_BANK_KINDS = ['owed', 'recovered', 'adjustment'] as const;

const SlotSchema = z.number().int().min(1).max(12);

export const CreateStaffAbsenceSchema = z.object({
  userId: idOf('user'),
  kind: z.enum(STAFF_ABSENCE_KINDS),
  startsOn: DateSchema,
  endsOn: DateSchema,
  /** One day only: the hours of absence; omitted = the whole day. */
  fromSlot: SlotSchema.optional(),
  toSlot: SlotSchema.optional(),
  note: z.string().trim().max(500).optional(),
});

export const StaffAbsenceSchema = z.object({
  id: z.string(),
  userId: z.string(),
  displayName: z.string(),
  kind: z.enum(STAFF_ABSENCE_KINDS),
  startsOn: z.string(),
  endsOn: z.string(),
  fromSlot: z.number().nullable(),
  toSlot: z.number().nullable(),
  note: z.string().nullable(),
  cancellation: CancellationSchema,
});

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it). Only for
// the column of old rows: since 8/11 the school names and orders its own types (AvailabilityType).
export const AVAILABILITY_KINDS = [
  'disposal',
  'enhancement',
  'project',
  'support_disposal',
] as const;

export const CreateAvailabilitySchema = z.object({
  teacherId: idOf('user'),
  weekday: z.number().int().min(1).max(7),
  slot: SlotSchema,
  validFrom: DateSchema,
  validTo: DateSchema.optional(),
  /** One of the school's own types of hour at disposal; none = a plain hour at disposal. */
  typeId: idOf('availabilityType').optional(),
  /** E.g. the project: «Bar didattico». */
  note: z.string().trim().max(200).optional(),
});

/** The hours at disposal in force on a date, for the office and the presidenza. */
export const AvailabilityListSchema = z.array(
  z.object({
    id: z.string(),
    teacherId: z.string(),
    teacherName: z.string(),
    weekday: z.number(),
    slot: z.number(),
    typeId: z.string().nullable(),
    /** The name the school gave the type, e.g. «Potenziamento». */
    typeName: z.string().nullable(),
    note: z.string().nullable(),
    validFrom: z.string(),
    validTo: z.string().nullable(),
  }),
);
export type AvailabilityList = z.infer<typeof AvailabilityListSchema>;

export const CreateHourBankEntrySchema = z.object({
  teacherId: idOf('user'),
  date: DateSchema,
  kind: z.enum(HOUR_BANK_KINDS),
  /** Positive; a correction may be negative. */
  minutes: z
    .number()
    .int()
    .min(-1440)
    .max(1440)
    .refine((m) => m !== 0, 'not zero'),
  note: z.string().trim().max(500).optional(),
});

export const HourBankSchema = z.object({
  teacherId: z.string(),
  /** Minutes the teacher still owes (negative: the school owes them). */
  balance: z.number(),
  /**
   * The owed minutes still open, oldest first, each to recover within two months of its day;
   * `expired` once past (the CCNL lets the school deduct them).
   */
  owed: z
    .array(
      z.object({
        date: z.string(),
        remaining: z.number(),
        dueBy: z.string(),
        expired: z.boolean(),
      }),
    )
    .optional(),
  entries: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      kind: z.enum(HOUR_BANK_KINDS),
      minutes: z.number(),
      substitutionId: z.string().nullable(),
      note: z.string().nullable(),
      cancellation: CancellationSchema,
    }),
  ),
});

/** An hour an absence leaves to cover: which class, which post, who is away. */
const CoverHourSchema = z.object({
  teachingId: z.string(),
  classGroupId: z.string(),
  className: z.string(),
  subjectId: z.string(),
  subjectName: z.string(),
  slot: z.number(),
  durationMinutes: z.number(),
  absentTeacherId: z.string(),
  absentTeacherName: z.string(),
});

/**
 * The vice-presidenza dashboard: hours left uncovered, and who can take each (hours with no
 * candidate first, then by hour and class); and the hours of the same absences already covered.
 */
export const CoverDashboardSchema = z.object({
  date: z.string(),
  /** Hours of the absences already given to a substitute, by hour and class. */
  covered: z.array(
    CoverHourSchema.extend({
      substitutionId: z.string(),
      substituteId: z.string(),
      substituteName: z.string(),
      /** When the substitute acknowledged it; null = call them. */
      seenAt: z.string().nullable(),
      /**
       * `cover`, or `anticipation`: the substitute does now their lesson of `movedSlot` and the
       * class leaves before it (SUB-6). New values may be added.
       */
      kind: z.string(),
      movedSlot: z.number().nullable(),
      /** The standing «firmato sul foglio», if any (SUB-7). */
      paperSignature: PaperSignatureSchema.nullable(),
      /** When the substitute signed the hour in the class register. */
      lessonSignedAt: z.string().nullable(),
      /** Notified, seen (register or paper), signed: under the school's choice (SUB-7). */
      progress: SubstitutionProgressSchema,
    }),
  ),
  /**
   * Whether the printed sheet keeps the column for the signatures (SUB-7): false when the school
   * uses only the register, and the sheet is a list for the front desk.
   */
  sheetSignatures: z.boolean(),
  /**
   * Hours of the absences solved without a substitute (SUB-6): the class enters later
   * (`late_entry`) or leaves earlier (`early_exit`), by an annotation of the class register.
   */
  resolved: z.array(
    CoverHourSchema.extend({
      kind: z.enum(['late_entry', 'early_exit']),
      classEventId: z.string(),
      /** The communication that told the families and the students, with its read receipts. */
      noticeId: z.string().nullable(),
    }),
  ),
  /**
   * Every class that enters later or leaves earlier that day, for the front desk (portineria):
   * also the early exits of the anticipations. By hour and class.
   */
  classChanges: z.array(
    z.object({
      classEventId: z.string(),
      classGroupId: z.string(),
      className: z.string(),
      campusId: z.string().nullable(),
      kind: z.enum(['late_entry', 'early_exit']),
      fromSlot: z.number(),
      toSlot: z.number(),
      /** The class enters at this hour (late entry) or leaves after it (early exit; 0: no lesson). */
      atSlot: z.number(),
    }),
  ),
  uncovered: z.array(
    CoverHourSchema.extend({
      /**
       * In the same hour more hours are still to cover than distinct teachers proposed for them:
       * not all can be covered, and choosing one takes a teacher from another.
       */
      contested: z.boolean(),
      /**
       * «Classe vigilata da»: a collaboratore scolastico watches the class until someone arrives
       * (SUB-9); null: nobody marked it. Absent from servers before SUB-9.
       */
      supervision: z
        .object({ id: z.string(), name: z.string(), at: z.string() })
        .nullable()
        .optional(),
      /** The absent teacher's post is a support post (sostegno): support teachers come first. */
      supportPost: z.boolean(),
      candidates: z.array(
        z.object({
          teacherId: z.string(),
          displayName: z.string(),
          available: z.boolean(),
          /** The school's type of the hour at disposal, when it is one with a type. */
          availableType: z.object({ id: z.string(), name: z.string() }).nullable(),
          owedMinutes: z.number(),
          substitutionsThisMonth: z.number(),
          /** Teaches in that class: knows the students. */
          teachesClass: z.boolean(),
          /** Their own class is away in that hour (stage, trip, closed): the hour is freed. */
          freed: z.boolean(),
          /** Teaches in another class of the same section. */
          sameSection: z.boolean(),
          /** At school before the hour, or teaching right after it. */
          atSchool: z.boolean(),
          /** The hour before or after is in another plesso. */
          campusChange: z.boolean(),
          /** Teaches in more than one plesso with no lesson next to the hour: check where. */
          checkCampus: z.boolean(),
          /** Holds a support post (sostegno) this year. */
          supportTeacher: z.boolean(),
          /**
           * A support teacher in co-presence in that class, there for a student: the presidenza
           * decides whether to take them.
           */
          supportInClass: z.boolean(),
          /**
           * A support teacher whose followed students in the class they are in are all away that
           * hour: free at no cost. Never who the student is.
           */
          followedStudentAbsent: z.boolean(),
          /**
           * Why, in ranking order: support_teacher, available, freed, followed_student_absent,
           * owes_hours, support_in_class, extra_hour, teaches_class, same_section, at_school,
           * campus_change, enhancement, project, support_disposal, check_campus (new values may
           * be added).
           */
          reasons: z.array(z.string()),
        }),
      ),
      /**
       * Who can anticipate (SUB-6): teaches the class's last hour of the day and is free now; does
       * that lesson in this hour and the class leaves an hour earlier. A group apart: they do not
       * count for `contested` nor for «nobody available». Empty when the school does not use them.
       */
      anticipations: z.array(
        z.object({
          teacherId: z.string(),
          displayName: z.string(),
          /** Their own teaching post in the class, in the hour that moves. */
          teachingId: z.string(),
          subjectName: z.string(),
          movedSlot: z.number(),
        }),
      ),
      /** The hour can be solved by a late entry of the class (its first hour of the day). */
      lateEntry: z.boolean(),
      /** The hour can be solved by an early exit of the class (its last hour of the day). */
      earlyExit: z.boolean(),
    }),
  ),
});

export const AssignCoverSchema = z.object({
  teachingId: idOf('teaching'),
  date: DateSchema,
  slot: SlotSchema,
  substituteId: idOf('user'),
  /** The substitute recovers owed hours with it (hour bank). */
  recovers: z.boolean().default(false),
});

/** The teacher of the class's last hour does it now; the class leaves an hour earlier (SUB-6). */
export const AnticipateCoverSchema = z.object({
  teachingId: idOf('teaching'),
  date: DateSchema,
  slot: SlotSchema,
  substituteId: idOf('user'),
});

/** The hour is solved without a substitute: the class enters later or leaves earlier (SUB-6). */
export const ResolveCoverSchema = z.object({
  teachingId: idOf('teaching'),
  date: DateSchema,
  slot: SlotSchema,
  kind: z.enum(['late_entry', 'early_exit']),
});

export type AnticipateCover = z.infer<typeof AnticipateCoverSchema>;
export type ResolveCover = z.infer<typeof ResolveCoverSchema>;
export type CreateStaffAbsence = z.infer<typeof CreateStaffAbsenceSchema>;
export type StaffAbsence = z.infer<typeof StaffAbsenceSchema>;
export type CreateAvailability = z.infer<typeof CreateAvailabilitySchema>;
export type CreateHourBankEntry = z.infer<typeof CreateHourBankEntrySchema>;
export type HourBank = z.infer<typeof HourBankSchema>;
export type CoverDashboard = z.infer<typeof CoverDashboardSchema>;
export type AssignCover = z.infer<typeof AssignCoverSchema>;

/**
 * A type of hour at disposal the school defines (potenziamento, progetto, «D» del sostegno, …):
 * the cover dashboard proposes typed hours in the order of the types.
 */
export const AvailabilityTypeSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** 0 first. */
  position: z.number(),
  archived: z.boolean(),
});
export type AvailabilityType = z.infer<typeof AvailabilityTypeSchema>;
export const AvailabilityTypeListSchema = z.array(AvailabilityTypeSchema);

export const SaveAvailabilityTypeSchema = z.object({ name: z.string().trim().min(1).max(60) });
export type SaveAvailabilityType = z.infer<typeof SaveAvailabilityTypeSchema>;

/** The types still in use, first to last: every one of them, each once. */
export const OrderAvailabilityTypesSchema = z.object({
  ids: z.array(idOf('availabilityType')).max(50),
});
export type OrderAvailabilityTypes = z.infer<typeof OrderAvailabilityTypesSchema>;
