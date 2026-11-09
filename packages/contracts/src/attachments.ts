import { z } from 'zod';
import { CancellationSchema } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const ATTACHMENT_OWNER_KINDS = [
  'communication',
  'homework',
  'consent_form',
  'student_plan',
  'scrutiny_minutes',
  'school_document',
  'meeting_minutes',
  'protocol_entry',
  'public_notice',
  'transparency_item',
  /** The unredacted original of an act of the albo: for the office, never public. */
  'public_notice_original',
  /**
   * The paper of a planned assessment (the composer's file, its print, its Word copy): for its
   * teacher and the presidenza until the teacher releases it to the class after the date (PRV-1).
   */
  'assessment',
  /** A request of the personnel desk: for the applicant and who decides it, reserved. */
  'staff_request',
  /** The signed signature sheet of a day's substitutions, scanned (SUB-7): for the office. */
  'substitution_sheet',
  /** A consent answer signed on paper and recorded by the office, scanned (HYB-2): for the office. */
  'consent_paper_answer',
  /**
   * The signed sheet of a circular, scanned (HYB-3), attached to the circular: for the office and
   * the presidenza (a strike's, with its adhesions: for who manages the personnel).
   */
  'circular_sheet',
  /** The scan of a paper justification (booklet page, signed form), HYB-4: staff of the class. */
  'justification',
  /**
   * The paper form of a pickup delegation, scanned with the copy of the delegate's identity
   * document (HYB-5): personal data, for the office and whoever checks the exit (the class).
   */
  'pickup_delegation',
  /** The paper request of a standing permission signed by the family, scanned (HYB-5). */
  'standing_permission_request',
  /** The paper request of an early exit signed by the family, scanned (HYB-5). */
  'early_exit_request',
  /** The signed attendance sheet of a meeting, scanned (HYB-7): read like the meeting. */
  'meeting_attendance_sheet',
  /** The minutes of a meeting signed on paper, scanned (HYB-7): read like the minutes. */
  'meeting_minutes_paper',
  /** The minutes of a scrutinio signed on paper, scanned (HYB-7): read like the minutes. */
  'scrutiny_minutes_paper',
  /** The tabellone of a scrutinio signed on paper, scanned (HYB-7): for the council. */
  'scrutiny_board_paper',
  /** The receipt of a disciplinary measure, signed by the family on paper, scanned (HYB-8). */
  'disciplinary_measure_delivery',
  /** An appeal to the organo di garanzia that came on paper or by PEC, scanned (HYB-8). */
  'disciplinary_appeal',
  /** The pagella handed over and signed on paper, scanned (HYB-10): for the office. */
  'report_card_receipt',
  /** The class's sheet of the day, signed on paper and scanned (HYB-11): office and class teachers. */
  'class_day_sheet',
  /** The ticked evacuation sheet of a roll call, scanned (HYB-11): office and class teachers. */
  'evacuation_roll_call',
] as const;

/** Query of an upload: the bytes are the body (`application/octet-stream`). */
export const UploadAttachmentQuerySchema = z.object({
  ownerKind: z.enum(ATTACHMENT_OWNER_KINDS),
  ownerId: z.string().regex(/^[a-z]{2,4}_[0-9a-hjkmnp-tv-z]{20}$/, 'expected an id'),
  filename: z.string().trim().min(1).max(255),
});

export const AttachmentListQuerySchema = UploadAttachmentQuerySchema.omit({ filename: true });

export const AttachmentSchema = z.object({
  id: z.string(),
  ownerKind: z.enum(ATTACHMENT_OWNER_KINDS),
  ownerId: z.string(),
  filename: z.string(),
  contentType: z.string(),
  sizeBytes: z.number(),
  sha256: z.string(),
  uploadedBy: z.string(),
  uploadedAt: z.string(),
  cancellation: CancellationSchema,
});

export type UploadAttachmentQuery = z.infer<typeof UploadAttachmentQuerySchema>;
export type AttachmentListQuery = z.infer<typeof AttachmentListQuerySchema>;
export type Attachment = z.infer<typeof AttachmentSchema>;
