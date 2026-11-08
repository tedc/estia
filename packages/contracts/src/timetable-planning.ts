import { z } from 'zod';
import { DateSchema, idOf } from './common';
import { TEACHING_KINDS } from './structure';

// Kept in sync with packages/domain/src/timetable-solver.ts (a test in apps/api checks it).
export const SCHOOL_PROFILES = ['liceo', 'tecnico', 'professionale', 'artistico'] as const;
// Kept in sync with packages/domain/src/timetable-drafts.ts.
export const TIMETABLE_DRAFT_STATUSES = ['queued', 'running', 'done', 'failed'] as const;
// Kept in sync with packages/domain/src/timetable-wishes.ts.
export const WISH_KINDS = ['free_day', 'start_from', 'end_by'] as const;

const Weekday = z.number().int().min(1).max(6);
const Slot = z.number().int().min(1).max(12);

/** The school's own weights over those of its profile (ORA-1): 0 switches a preference off. */
export const TimetableWeightsSchema = z
  .object({
    gap: z.number().min(0).max(1000),
    block: z.number().min(0).max(1000),
    repeat: z.number().min(0).max(1000),
    wish: z.number().min(0).max(1000),
    uneven: z.number().min(0).max(1000),
  })
  .partial();
export type TimetableWeights = z.infer<typeof TimetableWeightsSchema>;

/** The school week of a year for the generator. */
export const SaveTimetableSettingsSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  /** ISO weekdays: [1..5] for the short week, [1..6] with Saturday. */
  days: z.array(Weekday).min(1).max(6),
  morningSlots: z.number().int().min(1).max(8),
  /** Days with an afternoon; empty for a morning-only school. */
  afternoonDays: z.array(Weekday).max(6).default([]),
  afternoonSlots: z.number().int().min(0).max(6).default(0),
  profile: z.enum(SCHOOL_PROFILES),
  /** Whether the teachers' wishes (desiderata) count. */
  acceptsWishes: z.boolean().default(false),
  /** Last day (included) the teachers write their wishes (ORA-5); null = no deadline. */
  wishesDeadline: DateSchema.nullable().default(null),
  /** The kinds of wish the school takes: all three by default. */
  wishKinds: z
    .array(z.enum(WISH_KINDS))
    .max(3)
    .default([...WISH_KINDS]),
  /** A free day is chosen among at least this many days (1 = the teacher names the day). */
  wishesMinFreeDays: z.number().int().min(1).max(6).default(1),
  weights: TimetableWeightsSchema.optional(),
});
export type SaveTimetableSettings = z.infer<typeof SaveTimetableSettingsSchema>;

/** The weekly load of a teaching post: hours, preferred block, rooms. */
export const SaveTeachingLoadSchema = z.object({
  weeklyHours: z.number().int().min(1).max(40),
  /** 1 single hours; 2 or 3 consecutive hours for a laboratory. */
  blockSize: z.number().int().min(1).max(3).nullable().default(null),
  maxPerDay: z.number().int().min(1).max(8).nullable().default(null),
  /** Laboratories or gym it may use: one per hour of the lesson. */
  roomIds: z.array(idOf('resource')).max(20).default([]),
});
export type SaveTeachingLoad = z.infer<typeof SaveTeachingLoadSchema>;

/** Hours away (hard) and wishes (desiderata) of a teacher for a year. */
export const SaveTeacherTermsSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  unavailable: z
    .array(z.object({ day: Weekday, slot: Slot }))
    .max(72)
    .default([]),
  maxPerDay: z.number().int().min(1).max(8).nullable().default(null),
  /** A free day among these (giorno libero). */
  freeDayAmong: z.array(Weekday).max(6).default([]),
  /** Entry from this hour: 2 = from the second hour. */
  startFrom: Slot.nullable().default(null),
  /** Exit by this hour. */
  endBy: Slot.nullable().default(null),
});
export type SaveTeacherTerms = z.infer<typeof SaveTeacherTermsSchema>;

/** A teacher's own wishes for a year (ORA-5): only while the school takes them. */
export const SaveMyTimetableWishesSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  freeDayAmong: z.array(Weekday).max(6).default([]),
  startFrom: Slot.nullable().default(null),
  endBy: Slot.nullable().default(null),
});
export type SaveMyTimetableWishes = z.infer<typeof SaveMyTimetableWishesSchema>;

/** A wish in a generated draft: met or not, with the reason in Italian. */
export const WishOutcomeSchema = z.object({
  kind: z.enum(WISH_KINDS),
  /** «Giorno libero fra lunedì e venerdì», «Ingresso dalla 2ª ora». */
  label: z.string(),
  met: z.boolean(),
  /** Why it was not possible; null when met. */
  reason: z.string().nullable(),
});
export type WishOutcome = z.infer<typeof WishOutcomeSchema>;

/**
 * Teaching posts held at the same hours (ORA-6): religion and its alternative, languages of open
 * classes, the subjects of an articulation. Posts of the same study group and subject are always
 * together and need no set.
 */
export const SaveTimetableParallelSetSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  name: z.string().trim().min(1).max(120),
  teachingIds: z.array(idOf('teaching')).min(2).max(60),
});
export type SaveTimetableParallelSet = z.infer<typeof SaveTimetableParallelSetSchema>;

/** Renames a set or changes its posts: the year stays. */
export const UpdateTimetableParallelSetSchema = SaveTimetableParallelSetSchema.omit({
  schoolYearId: true,
});
export type UpdateTimetableParallelSet = z.infer<typeof UpdateTimetableParallelSetSchema>;

const Updated = { updatedAt: z.string(), updatedByName: z.string() };

export const TimetableSettingsSchema = z.object({
  id: z.string(),
  days: z.array(z.number()),
  morningSlots: z.number(),
  afternoonDays: z.array(z.number()),
  afternoonSlots: z.number(),
  profile: z.enum(SCHOOL_PROFILES),
  acceptsWishes: z.boolean(),
  wishesDeadline: z.string().nullable(),
  wishKinds: z.array(z.enum(WISH_KINDS)),
  wishesMinFreeDays: z.number(),
  weights: TimetableWeightsSchema.nullable(),
  ...Updated,
});
export type TimetableSettings = z.infer<typeof TimetableSettingsSchema>;

export const TimetablePlanningSchema = z.object({
  schoolYearId: z.string(),
  /** Null until the school sets its week. */
  settings: TimetableSettingsSchema.nullable(),
  /** The teaching posts of the year to place; support posts follow the students and stay out. */
  posts: z.array(
    z.object({
      teachingId: z.string(),
      kind: z.enum(TEACHING_KINDS),
      classGroupId: z.string(),
      className: z.string(),
      subjectId: z.string(),
      subjectName: z.string(),
      teacherId: z.string(),
      teacherName: z.string(),
      /** The study group of the post (religion, a language, an articulation), if any. */
      studyGroupId: z.string().nullable(),
      studyGroupName: z.string().nullable(),
      load: z
        .object({
          weeklyHours: z.number(),
          blockSize: z.number().nullable(),
          maxPerDay: z.number().nullable(),
          roomIds: z.array(z.string()),
        })
        .nullable(),
    }),
  ),
  teachers: z.array(
    z.object({
      teacherId: z.string(),
      name: z.string(),
      terms: z
        .object({
          unavailable: z.array(z.object({ day: z.number(), slot: z.number() })),
          maxPerDay: z.number().nullable(),
          freeDayAmong: z.array(z.number()),
          startFrom: z.number().nullable(),
          endBy: z.number().nullable(),
          wishesSentAt: z.string().nullable(),
        })
        .nullable(),
    }),
  ),
  /** Laboratories, gyms and rooms the posts may use. */
  rooms: z.array(z.object({ id: z.string(), kind: z.string(), name: z.string() })),
  /** The school's sets of posts at the same hours (ORA-6), archived ones left out. */
  parallelSets: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      teachingIds: z.array(z.string()),
      ...Updated,
    }),
  ),
  /**
   * Weekly hours of each class, from the loads, to compare with the week: posts at the same time
   * in a class count once.
   */
  classHours: z.array(
    z.object({ classGroupId: z.string(), className: z.string(), hours: z.number() }),
  ),
  /** What stops a draft today, in Italian: empty when the generator can start. */
  problems: z.array(z.string()),
});
export type TimetablePlanning = z.infer<typeof TimetablePlanningSchema>;

/** Asks the generator for a draft: same seed and data, same timetable. */
export const CreateTimetableDraftSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  seed: z.number().int().min(0).max(2_147_483_647).optional(),
  /** Moves of the search: more is slower and better (300 000 ≈ 2 s for 20 classes). */
  iterations: z.number().int().min(1000).max(3_000_000).default(300_000),
});
export type CreateTimetableDraft = z.infer<typeof CreateTimetableDraftSchema>;

const DraftCostsSchema = z.object({
  teacherGaps: z.number(),
  blocksBroken: z.number(),
  sameDayRepeats: z.number(),
  wishesUnmet: z.number(),
  unevenDays: z.number(),
});

export const TimetableDraftSummarySchema = z.object({
  id: z.string(),
  status: z.enum(TIMETABLE_DRAFT_STATUSES),
  seed: z.number(),
  iterations: z.number(),
  requestedByName: z.string(),
  createdAt: z.string(),
  finishedAt: z.string().nullable(),
  /** Null until generated; true when no hard rule is broken. */
  ok: z.boolean().nullable(),
  costs: DraftCostsSchema.nullable(),
  violationCount: z.number(),
  /** The date it became the timetable in force, if published. */
  publishedFrom: z.string().nullable(),
  /** The draft it was regenerated from, keeping its locked hours. */
  basedOnId: z.string().nullable(),
  /** When two of its hours were last swapped by hand. */
  editedAt: z.string().nullable(),
  /** The wishes it meets (ORA-5); null until generated. */
  wishes: z
    .object({ teachers: z.number(), total: z.number(), met: z.number(), considered: z.boolean() })
    .nullable(),
});
export type TimetableDraftSummary = z.infer<typeof TimetableDraftSummarySchema>;

export const TimetableDraftListSchema = z.object({ drafts: z.array(TimetableDraftSummarySchema) });
export type TimetableDraftList = z.infer<typeof TimetableDraftListSchema>;

export const TimetableDraftSchema = TimetableDraftSummarySchema.extend({
  /** Problems of the data found by the generator, in Italian. */
  setup: z.array(z.string()),
  /** Hard rules still broken, in Italian: empty for a valid timetable. */
  violations: z.array(z.string()),
  error: z.string().nullable(),
  placements: z.array(
    z.object({
      day: z.number(),
      slot: z.number(),
      classGroupId: z.string(),
      className: z.string(),
      subjectName: z.string(),
      teachingIds: z.array(z.string()),
      teachers: z.array(z.object({ id: z.string(), name: z.string() })),
      roomId: z.string().nullable(),
      roomName: z.string().nullable(),
      /** Locked: «Rigenera» keeps it where it is, and it cannot be swapped. */
      locked: z.boolean(),
    }),
  ),
  /** The locked hours: cells of a class, whatever lesson is in them. */
  locked: z.array(z.object({ classGroupId: z.string(), day: z.number(), slot: z.number() })),
  /** The wishes of each teacher who wrote some, met or not (ORA-5). */
  wishOutcomes: z.array(
    z.object({
      teacherId: z.string(),
      teacherName: z.string(),
      outcomes: z.array(WishOutcomeSchema),
    }),
  ),
});
export type TimetableDraft = z.infer<typeof TimetableDraftSchema>;

const DraftHourSchema = z.object({ day: Weekday, slot: Slot });

/** Two hours of the same class exchange their lessons (ORA-4). */
export const SwapTimetableHoursSchema = z.object({
  classGroupId: idOf('classGroup'),
  from: DraftHourSchema,
  to: DraftHourSchema,
});
export type SwapTimetableHours = z.infer<typeof SwapTimetableHoursSchema>;

/** The locked hours of a draft, all of them: an empty list unlocks every hour. */
export const LockTimetableHoursSchema = z.object({
  hours: z
    .array(z.object({ classGroupId: idOf('classGroup'), day: Weekday, slot: Slot }))
    .max(2000),
});
export type LockTimetableHours = z.infer<typeof LockTimetableHoursSchema>;

/** A new draft from today's data, with the locked hours of this one where they are. */
export const RegenerateTimetableDraftSchema = z.object({
  seed: z.number().int().min(0).max(2_147_483_647).optional(),
  /** Moves of the search; the same as the draft it comes from when absent. */
  iterations: z.number().int().min(1000).max(3_000_000).optional(),
});
export type RegenerateTimetableDraft = z.infer<typeof RegenerateTimetableDraftSchema>;

/** Publishes a valid draft as the timetable in force of its classes from a date. */
export const PublishTimetableDraftSchema = z.object({ validFrom: DateSchema });
export type PublishTimetableDraft = z.infer<typeof PublishTimetableDraftSchema>;

/** What a teacher sees of their wishes for a year (ORA-5). */
export const MyTimetableWishesSchema = z.object({
  schoolYearId: z.string(),
  /** Whether the school takes wishes this year. */
  accepts: z.boolean(),
  /** Whether the teacher may write them today. */
  open: z.boolean(),
  /** Last day (included) to write them; null = no deadline. */
  deadline: z.string().nullable(),
  kinds: z.array(z.enum(WISH_KINDS)),
  minFreeDays: z.number(),
  /** The school week, for the choices: null until the school sets it. */
  week: z.object({ days: z.array(z.number()), slots: z.number() }).nullable(),
  /** The wishes written; null if none. */
  wishes: z
    .object({
      freeDayAmong: z.array(z.number()),
      startFrom: z.number().nullable(),
      endBy: z.number().nullable(),
      sentAt: z.string().nullable(),
    })
    .nullable(),
  /** The latest published draft of the year and the teacher's wishes in it; null if none. */
  published: z
    .object({
      draftId: z.string(),
      publishedFrom: z.string(),
      outcomes: z.array(WishOutcomeSchema),
    })
    .nullable(),
});
export type MyTimetableWishes = z.infer<typeof MyTimetableWishesSchema>;
