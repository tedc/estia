import { z } from 'zod';
import { DateSchema, idOf } from './common';
import { ActChannelSchema, ActProgressSchema, PaperRecordSchema } from './paper-or-register';

/**
 * Meetings and report cards between paper and register (HYB-10), as the school decides:
 * `meetingBooking` — the family books in the register (`register`), the teacher or the office
 * book for a request on the diary or by phone (`paper`), or `both`; `reportCardReceipt` — the
 * family confirms in the register it has seen the pagella (`register`), the office records it
 * handed over and signed (`paper`), or `both`. Both start with `both`.
 */
export const MeetingReportCardSettingsSchema = z.object({
  meetingBooking: ActChannelSchema,
  reportCardReceipt: ActChannelSchema,
});
export type MeetingReportCardSettings = z.infer<typeof MeetingReportCardSettingsSchema>;

/**
 * One meeting of a day, for the printable list with the signature column (HYB-10): the teacher
 * sees their own, the presidenza and the office every teacher's.
 */
export const DayMeetingSchema = z.object({
  bookingId: z.string(),
  slotId: z.string(),
  teacherId: z.string(),
  teacherName: z.string(),
  startsAt: z.string(),
  durationMinutes: z.number(),
  location: z.string(),
  online: z.boolean(),
  studentId: z.string(),
  studentName: z.string(),
  guardianId: z.string(),
  guardianName: z.string(),
  /** Who booked for the guardian (the teacher, the office); null = the guardian in the register. */
  bookedByName: z.string().nullable(),
  /** «Colloquio avvenuto», marked by the teacher; null = not yet. */
  heldAt: z.string().nullable(),
});
export type DayMeeting = z.infer<typeof DayMeetingSchema>;

/** The meetings of a day, with the school's choice (no signature column with the register only). */
export const DayMeetingsSchema = z.object({
  date: DateSchema,
  channel: ActChannelSchema,
  /** Whether the printed list keeps the signature column: the school takes paper. */
  signatureColumn: z.boolean(),
  meetings: z.array(DayMeetingSchema),
});
export type DayMeetings = z.infer<typeof DayMeetingsSchema>;

/** The office records the pagella handed over on paper, signed by a guardian on a date. */
export const RecordReportCardPaperReceiptSchema = z.object({
  guardianId: idOf('user'),
  signedOn: DateSchema,
});
export type RecordReportCardPaperReceipt = z.infer<typeof RecordReportCardPaperReceiptSchema>;

/** A standing paper receipt: who recorded it and when, the guardian who signed, the date. */
export const ReportCardPaperReceiptSchema = PaperRecordSchema.extend({
  guardianId: z.string(),
  guardianName: z.string(),
  signedOn: z.string(),
});
export type ReportCardPaperReceipt = z.infer<typeof ReportCardPaperReceiptSchema>;

/** One student of the class summary of the receipts of a pagella. */
export const ReportCardReceiptRowSchema = z.object({
  studentId: z.string(),
  givenName: z.string(),
  familyName: z.string(),
  progress: ActProgressSchema,
  /** The first confirmation in the register: who and when; null = none. */
  acknowledgement: z.object({ byName: z.string(), at: z.string() }).nullable(),
  paper: ReportCardPaperReceiptSchema.nullable(),
});
export type ReportCardReceiptRow = z.infer<typeof ReportCardReceiptRowSchema>;

/** Who has seen the pagella of a closed scrutinio, in the register or on paper, and who is missing. */
export const ReportCardReceiptsSchema = z.object({
  scrutinyId: z.string(),
  closedAt: z.string().nullable(),
  channel: ActChannelSchema,
  /** Whether the printed delivery sheet keeps the signature column: the school takes paper. */
  signatureColumn: z.boolean(),
  summary: z.object({
    total: z.number(),
    inRegister: z.number(),
    onPaper: z.number(),
    missing: z.number(),
  }),
  students: z.array(ReportCardReceiptRowSchema),
});
export type ReportCardReceipts = z.infer<typeof ReportCardReceiptsSchema>;

/** What the family sees of the receipt of one pagella (in `GET /students/:id/report-cards`). */
export const MyReportCardReceiptSchema = z.object({
  progress: ActProgressSchema,
  /** Whether this person may still confirm in the register. */
  mayAcknowledge: z.boolean(),
  acknowledgedByMe: z.boolean(),
});
export type MyReportCardReceipt = z.infer<typeof MyReportCardReceiptSchema>;
