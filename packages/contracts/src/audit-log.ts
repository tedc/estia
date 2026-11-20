import { z } from 'zod';
import { DateSchema, idOf } from './common';

/**
 * The register of actions (`audit_log`) and of the sign-in events (`access_log`), read by who
 * answers for the school's data (SEC-11): «who opened my child's PEI», a breach to assess
 * (art. 33 GDPR). Read only; every consultation is itself a row (`audit_log.read`,
 * `access_log.read`). Newest first, a page at a time: pass `nextCursor` back as `cursor`.
 */
const page = {
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().max(200).optional(),
  /** From this day, included (Italian calendar date). */
  from: DateSchema.optional(),
  /** Up to this day, included. */
  to: DateSchema.optional(),
};

export const AuditLogQuerySchema = z.object({
  ...page,
  /** The rows about this student: as the target or as `details.studentId`. */
  studentId: idOf('student').optional(),
  /** The rows of this person. */
  actorId: idOf('user').optional(),
  /** The start of the action name: `student_plan.` or `health_note.read`. */
  action: z
    .string()
    .max(80)
    .regex(/^[a-z0-9_.]+$/, 'lowercase letters, digits, _ and .')
    .optional(),
});
export type AuditLogQuery = z.infer<typeof AuditLogQuerySchema>;

export const AuditLogEntrySchema = z.object({
  id: z.string(),
  occurredAt: z.string(),
  /** `human`, `agent` or `system`; tolerate values added later. */
  actorKind: z.string(),
  actorId: z.string().nullable(),
  /** The name of the person, when they are still in this school. */
  actorName: z.string().nullable(),
  action: z.string(),
  targetId: z.string().nullable(),
  /** The student the row is about, when known. */
  studentId: z.string().nullable(),
  /** Ids, counts and reasons as recorded: never the content of a special-category datum. */
  details: z.record(z.string(), z.unknown()),
});
export type AuditLogEntry = z.infer<typeof AuditLogEntrySchema>;

export const AuditLogPageSchema = z.object({
  items: z.array(AuditLogEntrySchema),
  nextCursor: z.string().nullable(),
});
export type AuditLogPage = z.infer<typeof AuditLogPageSchema>;

/** What happened at sign-in; add values at the end, clients tolerate unknown ones. */
export const ACCESS_EVENTS = [
  'sign_in',
  'sign_in_failed',
  'identity_linked',
  'password_set',
  'password_link_requested',
  'sign_out',
] as const;

export const AccessLogQuerySchema = z.object({
  ...page,
  userId: idOf('user').optional(),
  event: z.enum(ACCESS_EVENTS).optional(),
});
export type AccessLogQuery = z.infer<typeof AccessLogQuerySchema>;

export const AccessLogEntrySchema = z.object({
  id: z.string(),
  occurredAt: z.string(),
  userId: z.string().nullable(),
  userName: z.string().nullable(),
  event: z.string(),
  /** `password`, `spid` or `cie`, when known. */
  method: z.string().nullable(),
  ipAddress: z.string().nullable(),
});
export type AccessLogEntry = z.infer<typeof AccessLogEntrySchema>;

export const AccessLogPageSchema = z.object({
  items: z.array(AccessLogEntrySchema),
  nextCursor: z.string().nullable(),
});
export type AccessLogPage = z.infer<typeof AccessLogPageSchema>;
