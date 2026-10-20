import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const OUT_OF_CLASS_KINDS = [
  'pcto',
  'orientation',
  'help_desk',
  'competition',
  'assembly',
  'other',
] as const;

/** Where a student is in an hour (add-only: clients tolerate unknown values). */
export const PRESENCE_STATUSES = [
  'present',
  'absent',
  'not_yet_entered',
  'exited',
  'out_of_class',
] as const;

const SlotSchema = z.number().int().min(1).max(12);

export const CreateOutOfClassSchema = z
  .object({
    studentId: idOf('student'),
    date: DateSchema,
    fromSlot: SlotSchema,
    toSlot: SlotSchema,
    kind: z.enum(OUT_OF_CLASS_KINDS),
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

export const RollCallEntrySchema = z.object({
  studentId: z.string(),
  givenName: z.string(),
  familyName: z.string(),
  status: z.enum(PRESENCE_STATUSES),
  /** The activity, when `out_of_class`. */
  activity: z.enum(OUT_OF_CLASS_KINDS).nullable(),
});

/** The roll call of one hour of a class: every enrolled student and where they are. */
export const RollCallSchema = z.object({
  classGroupId: z.string(),
  date: z.string(),
  slot: z.number(),
  students: z.array(RollCallEntrySchema),
});

export type CreateOutOfClass = z.infer<typeof CreateOutOfClassSchema>;
export type OutOfClass = z.infer<typeof OutOfClassSchema>;
export type RollCallEntry = z.infer<typeof RollCallEntrySchema>;
export type RollCall = z.infer<typeof RollCallSchema>;
