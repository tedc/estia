import { z } from 'zod';
import { CancellationSchema } from './common';
import { PRESENCE_STATUSES } from './presence';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const HEALTH_NOTE_KINDS = ['life_saving_medication', 'severe_allergy', 'other'] as const;

const PersonSchema = z.object({
  studentId: z.string(),
  givenName: z.string(),
  familyName: z.string(),
  /**
   * The student has a standing health note (life-saving medication, severe allergy): only that
   * there is one; the content is at `GET /students/:id/health-notes`, for who may read it.
   */
  hasHealthNote: z.boolean().optional(),
});

/**
 * The evacuation list of a class at a moment: who is expected in the room, and who of the
 * enrolled students is not, and why (absent, not yet entered, exited, out of class, religion).
 */
export const EvacuationListSchema = z.object({
  classGroupId: z.string(),
  date: z.string(),
  slot: z.number(),
  /** `HH:MM` when the list is for an exact time (now, by default). */
  time: z.string().nullable(),
  religionHour: z.boolean(),
  expected: z.array(PersonSchema),
  away: z.array(PersonSchema.extend({ status: z.enum(PRESENCE_STATUSES) })),
});

/** The evacuation list of a plesso (or of the whole school): one list per class. */
export const SiteEvacuationListSchema = z.object({
  /** Null: the whole school. */
  campusId: z.string().nullable(),
  date: z.string(),
  slot: z.number(),
  time: z.string().nullable(),
  classes: z.array(EvacuationListSchema),
});

export const CreateHealthNoteSchema = z.object({
  kind: z.enum(HEALTH_NOTE_KINDS),
  text: z.string().trim().min(3).max(2000),
});

export const HealthNoteSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  kind: z.enum(HEALTH_NOTE_KINDS),
  text: z.string(),
  recordedBy: z.string(),
  createdAt: z.string(),
  cancellation: CancellationSchema,
});

export type EvacuationList = z.infer<typeof EvacuationListSchema>;
export type SiteEvacuationList = z.infer<typeof SiteEvacuationListSchema>;
export type CreateHealthNote = z.infer<typeof CreateHealthNoteSchema>;
export type HealthNote = z.infer<typeof HealthNoteSchema>;
