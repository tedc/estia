import { z } from 'zod';
import { CancellationSchema, ClockSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const OUT_OF_CLASS_KINDS = [
  'pcto',
  'orientation',
  'help_desk',
  'competition',
  'assembly',
  'other',
  // Computed from the participants of a field trip, never entered by hand.
  'field_trip',
] as const;

export const RELIGION_CHOICES = [
  'catholic_religion',
  'alternative_activity',
  'assisted_study',
  'unassisted_study',
  'leave_school',
] as const;
export const EXEMPTION_KINDS = ['physical_education_practice', 'other'] as const;
export const STANDING_PERMISSION_KINDS = ['early_exit', 'late_entry'] as const;

/** Where a student is in an hour (add-only: clients tolerate unknown values). */
export const PRESENCE_STATUSES = [
  'present',
  'absent',
  'not_yet_entered',
  'exited',
  'out_of_class',
  'not_attending_religion',
  // Away by a disciplinary suspension: not an absence to justify.
  'suspended',
] as const;

const SlotSchema = z.number().int().min(1).max(12);

export const CreateOutOfClassSchema = z
  .object({
    studentId: idOf('student'),
    date: DateSchema,
    fromSlot: SlotSchema,
    toSlot: SlotSchema,
    /** `field_trip` comes from the field trips (`/field-trips`), not from here. */
    kind: z.enum(OUT_OF_CLASS_KINDS).refine((k) => k !== 'field_trip', 'use /field-trips'),
    /** Required for `other`. */
    note: z.string().trim().min(1).max(500).optional(),
  })
  .refine((v) => v.fromSlot <= v.toSlot, {
    message: 'fromSlot must not follow toSlot',
    path: ['toSlot'],
  })
  .refine((v) => v.kind !== 'other' || v.note, {
    message: 'note is required for other',
    path: ['note'],
  });

export const OutOfClassSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  date: z.string(),
  fromSlot: z.number(),
  toSlot: z.number(),
  kind: z.enum(OUT_OF_CLASS_KINDS),
  note: z.string().nullable(),
  recordedBy: z.string(),
  cancellation: CancellationSchema,
});

export const CreateReligionChoiceSchema = z.object({
  studentId: idOf('student'),
  schoolYearId: idOf('schoolYear'),
  choice: z.enum(RELIGION_CHOICES),
});
export const ReligionChoiceSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  schoolYearId: z.string(),
  choice: z.enum(RELIGION_CHOICES),
  recordedBy: z.string(),
  cancellation: CancellationSchema,
});

export const CreateExemptionSchema = z
  .object({
    studentId: idOf('student'),
    kind: z.enum(EXEMPTION_KINDS),
    startsOn: DateSchema,
    endsOn: DateSchema,
    /** Required for `other`. */
    note: z.string().trim().min(1).max(500).optional(),
  })
  .refine((v) => v.startsOn <= v.endsOn, {
    message: 'startsOn must not follow endsOn',
    path: ['endsOn'],
  })
  .refine((v) => v.kind !== 'other' || v.note, {
    message: 'note is required for other',
    path: ['note'],
  });
export const ExemptionSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  kind: z.enum(EXEMPTION_KINDS),
  startsOn: z.string(),
  endsOn: z.string(),
  note: z.string().nullable(),
  recordedBy: z.string(),
  cancellation: CancellationSchema,
});

export const CreateStandingPermissionSchema = z
  .object({
    studentId: idOf('student'),
    kind: z.enum(STANDING_PERMISSION_KINDS),
    /** ISO weekdays, 1 = Monday. */
    weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
    clockTime: ClockSchema,
    startsOn: DateSchema,
    endsOn: DateSchema,
    reason: z.string().trim().min(3).max(500),
    /** The collegio's derogations cover it: its minutes do not count against year validity. */
    countsAsDerogation: z.boolean().default(false),
    /** The deliberation of the teachers' board whose derogations cover it. */
    deliberationId: idOf('deliberation').optional(),
  })
  .refine((v) => !v.deliberationId || v.countsAsDerogation, {
    message: 'a deliberation is cited only for a derogation',
    path: ['deliberationId'],
  })
  .refine((v) => v.startsOn <= v.endsOn, {
    message: 'startsOn must not follow endsOn',
    path: ['endsOn'],
  })
  .refine((v) => new Set(v.weekdays).size === v.weekdays.length, {
    message: 'weekdays must not repeat',
    path: ['weekdays'],
  });
export const StandingPermissionSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  kind: z.enum(STANDING_PERMISSION_KINDS),
  weekdays: z.array(z.number()),
  clockTime: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
  reason: z.string(),
  countsAsDerogation: z.boolean(),
  grantedBy: z.string(),
  cancellation: CancellationSchema,
});

export const RollCallEntrySchema = z.object({
  studentId: z.string(),
  givenName: z.string(),
  familyName: z.string(),
  status: z.enum(PRESENCE_STATUSES),
  /** The activity, when `out_of_class`. */
  activity: z.enum(OUT_OF_CLASS_KINDS).nullable(),
  /** Only when `not_attending_religion`: where the student is instead. */
  religionChoice: z.enum(RELIGION_CHOICES).nullable(),
  /** Exemptions valid that day (e.g. physical education practice). */
  exemptions: z.array(z.enum(EXEMPTION_KINDS)),
  /** Standing permissions of that day, to pre-fill the late entry or early exit. */
  permissions: z.array(
    z.object({ id: z.string(), kind: z.enum(STANDING_PERMISSION_KINDS), clockTime: z.string() }),
  ),
});

/** The roll call of one hour of a class: every enrolled student and where they are. */
export const RollCallSchema = z.object({
  classGroupId: z.string(),
  date: z.string(),
  slot: z.number(),
  /** The hour is a Catholic religion lesson: who does not attend it is elsewhere. */
  religionHour: z.boolean(),
  students: z.array(RollCallEntrySchema),
});

/**
 * The roll call of a study group in one hour (the alternative activity to religion, a language
 * group): its members enrolled that day, from any class, and where they are.
 */
export const StudyGroupRollCallSchema = z.object({
  studyGroupId: z.string(),
  name: z.string(),
  kind: z.string(),
  date: z.string(),
  slot: z.number(),
  students: z.array(
    RollCallEntrySchema.extend({ classGroupId: z.string(), className: z.string() }),
  ),
});

export type StudyGroupRollCall = z.infer<typeof StudyGroupRollCallSchema>;
export type CreateOutOfClass = z.infer<typeof CreateOutOfClassSchema>;
export type OutOfClass = z.infer<typeof OutOfClassSchema>;
export type CreateReligionChoice = z.infer<typeof CreateReligionChoiceSchema>;
export type ReligionChoiceResponse = z.infer<typeof ReligionChoiceSchema>;
export type CreateExemption = z.infer<typeof CreateExemptionSchema>;
export type Exemption = z.infer<typeof ExemptionSchema>;
export type CreateStandingPermission = z.infer<typeof CreateStandingPermissionSchema>;
export type StandingPermissionResponse = z.infer<typeof StandingPermissionSchema>;
export type RollCallEntry = z.infer<typeof RollCallEntrySchema>;
export type RollCall = z.infer<typeof RollCallSchema>;
