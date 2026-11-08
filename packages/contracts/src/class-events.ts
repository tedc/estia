import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const CLASS_EVENT_KINDS = [
  'class_assembly',
  'strike',
  'field_trip',
  'evacuation_drill',
  'communication_read',
  'other',
  /** The whole class is away on a work placement (stage, PCTO): its teachers are free. */
  'work_placement',
  /** The class enters later, in these hours: decided that morning to cover an absence (SUB-6). */
  'late_entry',
  /** The class leaves earlier, in these hours (SUB-6). */
  'early_exit',
] as const;

const SlotSchema = z.number().int().min(1).max(12);

/** An annotation of the class register; without hours it concerns the whole day. */
export const CreateClassEventSchema = z.object({
  classGroupId: idOf('classGroup'),
  date: DateSchema,
  kind: z.enum(CLASS_EVENT_KINDS),
  fromSlot: SlotSchema.optional(),
  toSlot: SlotSchema.optional(),
  /** Required for `other`. */
  note: z.string().trim().min(1).max(2000).optional(),
  /** Required for `communication_read`, and only there. */
  communicationId: idOf('communication').optional(),
});

export const ClassEventSchema = z.object({
  id: z.string(),
  classGroupId: z.string(),
  date: z.string(),
  kind: z.enum(CLASS_EVENT_KINDS),
  fromSlot: z.number().nullable(),
  toSlot: z.number().nullable(),
  note: z.string().nullable(),
  communicationId: z.string().nullable(),
  communicationTitle: z.string().nullable(),
  authorId: z.string(),
  cancellation: CancellationSchema,
});

export type CreateClassEvent = z.infer<typeof CreateClassEventSchema>;
export type ClassEvent = z.infer<typeof ClassEventSchema>;
