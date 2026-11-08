import { z } from 'zod';
import { BODY_MEMBER_ROLES } from './bodies';
import { DateSchema } from './common';
import { ActChannelSchema, ActProgressSchema, PaperRecordSchema } from './paper-or-register';

// Kept in sync with packages/domain/src/collegial-signatures.ts (a test in apps/api checks it).
/** Who signs a collegial act (HYB-7). Values may be added, never renamed. */
export const COLLEGIAL_SIGNER_ROLES = ['chair', 'secretary', 'teacher'] as const;
/** How an attendance was taken: by the secretary, by the member with a tap, from the sheet. */
export const ATTENDANCE_SOURCES = ['register', 'self', 'sheet'] as const;

/**
 * Collegial bodies and scrutini between paper and register (HYB-7), as the school decides:
 * where the attendance of a meeting is taken, where the minutes (of meetings and scrutini) and
 * the tabellone are signed (`register`, `paper` or `both`, the starting value), and whether every
 * teacher of the council signs the tabellone, not only the chair and the secretary.
 */
export const CollegialSignatureSettingsSchema = z.object({
  attendance: ActChannelSchema,
  minutes: ActChannelSchema,
  board: ActChannelSchema,
  boardTeachersSign: z.boolean(),
});
export type CollegialSignatureSettings = z.infer<typeof CollegialSignatureSettingsSchema>;

/** Sign a collegial act in the register, in a role. */
export const SignCollegialActSchema = z.object({ role: z.enum(COLLEGIAL_SIGNER_ROLES) });
export type SignCollegialAct = z.infer<typeof SignCollegialActSchema>;

/** «Firmato su carta», recorded by the office: the date written on the signed sheet. */
export const RecordPaperSignatureSchema = z.object({ signedOn: DateSchema });
export type RecordPaperSignature = z.infer<typeof RecordPaperSignatureSchema>;

/**
 * The signatures of a collegial act (the minutes of a meeting or of a scrutinio, a tabellone):
 * the school's choice for the step, where it stands, each signature it wants (filled or not),
 * and the standing paper record, whose id the scanned sheet is attached to.
 */
export const CollegialSignaturesSchema = z.object({
  channel: ActChannelSchema,
  progress: ActProgressSchema.extend({ signed: z.number(), of: z.number() }),
  slots: z.array(
    z.object({
      /** `chair`, `secretary`, `teacher` (new values may be added). */
      role: z.string(),
      userId: z.string().nullable(),
      displayName: z.string().nullable(),
      signature: z
        .object({ userId: z.string(), displayName: z.string(), signedAt: z.string() })
        .nullable(),
    }),
  ),
  paper: PaperRecordSchema.extend({ signedOn: z.string() }).nullable(),
});
export type CollegialSignatures = z.infer<typeof CollegialSignaturesSchema>;

/**
 * The attendance sheet of a meeting (HYB-7): the school's choice for the attendance, the
 * convened with how their attendance was taken, the row of who asks (to mark «presente» with a
 * tap) and whether they may now.
 */
export const AttendanceSheetSchema = z.object({
  channel: ActChannelSchema,
  rows: z.array(
    z.object({
      attendanceId: z.string(),
      userId: z.string().nullable(),
      displayName: z.string(),
      role: z.enum(BODY_MEMBER_ROLES),
      present: z.boolean().nullable(),
      justified: z.boolean(),
      /** `register`, `self`, `sheet` (new values may be added); null = not taken yet. */
      source: z.string().nullable(),
      recordedAt: z.string().nullable(),
    }),
  ),
  /** The row of who asks, if convened. */
  mine: z.string().nullable(),
  /** Who asks may now mark themselves present; else why not (a stable code). */
  selfMark: z.object({ ok: z.boolean(), reason: z.string().nullable() }),
});
export type AttendanceSheet = z.infer<typeof AttendanceSheetSchema>;
