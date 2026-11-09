import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';
import { ActChannelSchema, ActProgressSchema, PaperRecordSchema } from './paper-or-register';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const DISCIPLINARY_BODIES = ['class_council', 'school_council'] as const;
export const DISCIPLINARY_MEASURE_KINDS = [
  'warning',
  'suspension',
  'suspension_with_attendance',
  'community_service',
  'other',
] as const;

export const CreateDisciplinaryMeasureSchema = z.object({
  studentId: idOf('student'),
  body: z.enum(DISCIPLINARY_BODIES),
  kind: z.enum(DISCIPLINARY_MEASURE_KINDS),
  decidedOn: DateSchema,
  startsOn: DateSchema.optional(),
  endsOn: DateSchema.optional(),
  /** Days of suspension: required for the suspensions, and only there. */
  days: z.number().int().min(1).max(365).optional(),
  description: z.string().trim().min(3).max(4000),
  /** Disciplinary notes of the student's class the measure follows. */
  noteIds: z.array(idOf('note')).max(50).default([]),
});

export const DisciplinaryMeasureSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  body: z.enum(DISCIPLINARY_BODIES),
  kind: z.enum(DISCIPLINARY_MEASURE_KINDS),
  decidedOn: z.string(),
  startsOn: z.string().nullable(),
  endsOn: z.string().nullable(),
  days: z.number().nullable(),
  description: z.string(),
  noteIds: z.array(z.string()),
  recordedBy: z.string(),
  cancellation: CancellationSchema,
});

export type CreateDisciplinaryMeasure = z.infer<typeof CreateDisciplinaryMeasureSchema>;
export type DisciplinaryMeasure = z.infer<typeof DisciplinaryMeasureSchema>;

/** An appeal to the organo di garanzia, filed by a guardian or by the student of age. */
export const FileAppealSchema = z.object({
  grounds: z.string().trim().min(10).max(4000),
});
/** The decision of the organo di garanzia, once. */
export const DecideAppealSchema = z.object({
  outcome: z.enum(['accepted', 'rejected']),
  decidedOn: DateSchema,
  reason: z.string().trim().min(3).max(2000),
});
export const AppealSchema = z.object({
  id: z.string(),
  measureId: z.string(),
  filedOn: z.string(),
  /** Who filed it in the register; for an appeal on paper or by PEC, who recorded it. */
  filedBy: z.string(),
  /** `register`, `paper` or `pec` (HYB-8); new values may be added. */
  via: z.string(),
  /** Who signed an appeal that came on paper or by PEC; null for one filed in the register. */
  signerName: z.string().nullable(),
  grounds: z.string(),
  outcome: z.enum(['accepted', 'rejected']).nullable(),
  decidedOn: z.string().nullable(),
  decisionReason: z.string().nullable(),
  cancellation: CancellationSchema,
});
export type FileAppeal = z.infer<typeof FileAppealSchema>;
export type DecideAppeal = z.infer<typeof DecideAppealSchema>;
export type Appeal = z.infer<typeof AppealSchema>;

// ── Between paper and register (HYB-8) ──────────────────────────────────────

// Kept in sync with packages/domain/src/discipline-paper.ts (a test in apps/api checks it).
/** Which notes ask the family for a «visto»: none, the disciplinary ones, every one it sees. */
export const NOTE_ACKNOWLEDGEMENT_SCOPES = ['none', 'disciplinary', 'all'] as const;
/** How an appeal reached the school: the register, paper at the office, PEC. */
export const APPEAL_VIAS = ['register', 'paper', 'pec'] as const;

/**
 * The receipt of a measure signed on paper, recorded by the office: the day it was handed over
 * and who signed it, a guardian of the student (their name is taken from the register) or a name
 * as written on the receipt.
 */
export const RecordMeasureDeliverySchema = z
  .object({
    deliveredOn: DateSchema,
    guardianUserId: idOf('user').optional(),
    signerName: z.string().trim().min(3).max(200).optional(),
  })
  .refine((v) => v.guardianUserId !== undefined || v.signerName !== undefined, {
    message: 'say who signed the receipt',
    path: ['signerName'],
  });
export type RecordMeasureDelivery = z.infer<typeof RecordMeasureDeliverySchema>;

/**
 * An appeal that came on paper or by PEC, recorded by the office: the day it was presented
 * (it counts for the term), who signed it, its grounds (or a short summary of the scanned paper).
 */
export const RecordPaperAppealSchema = z.object({
  filedOn: DateSchema,
  via: z.enum(['paper', 'pec']),
  signerName: z.string().trim().min(3).max(200),
  grounds: z.string().trim().min(3).max(4000),
});
export type RecordPaperAppeal = z.infer<typeof RecordPaperAppealSchema>;

/** The «visto» of a note, for one of the students it is about. */
export const NoteAcknowledgementRequestSchema = z.object({ studentId: idOf('student') });
export type NoteAcknowledgementRequest = z.infer<typeof NoteAcknowledgementRequestSchema>;

export const CancelNotePaperAcknowledgementSchema = z.object({
  studentId: idOf('student'),
  reason: z.string().trim().min(3).max(500),
});
export type CancelNotePaperAcknowledgement = z.infer<typeof CancelNotePaperAcknowledgementSchema>;

/** A notice taken in the register: who (a guardian or the student) and when. */
export const RegisterViewSchema = z.object({ userId: z.string(), at: z.string() });

/** The receipt of a measure, standing: the record of the office plus the day and the signer. */
export const MeasureDeliverySchema = PaperRecordSchema.extend({
  deliveredOn: z.string(),
  signerName: z.string(),
  guardianUserId: z.string().nullable(),
});
export type MeasureDelivery = z.infer<typeof MeasureDeliverySchema>;

/**
 * Where the notices of a student's measures and notes stand (HYB-8), with the school's choice so
 * that a client knows what to offer: only measures and notes the person may see.
 */
export const DisciplineAcknowledgementsSchema = z.object({
  channels: z.object({
    measureNotice: ActChannelSchema,
    appeal: ActChannelSchema,
    noteAcknowledgement: ActChannelSchema,
  }),
  measures: z.array(
    z.object({
      measureId: z.string(),
      progress: ActProgressSchema,
      views: z.array(RegisterViewSchema),
      delivery: MeasureDeliverySchema.nullable(),
      /** The latest appeal not withdrawn, if any. */
      appeal: z
        .object({ id: z.string(), filedOn: z.string(), via: z.string(), decided: z.boolean() })
        .nullable(),
    }),
  ),
  notes: z.array(
    z.object({
      noteId: z.string(),
      /** Whether the school asks the «visto» for this note. */
      asked: z.boolean(),
      progress: ActProgressSchema,
      views: z.array(RegisterViewSchema),
      paper: PaperRecordSchema.nullable(),
    }),
  ),
});
export type DisciplineAcknowledgements = z.infer<typeof DisciplineAcknowledgementsSchema>;
