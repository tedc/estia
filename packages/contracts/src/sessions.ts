import { z } from 'zod';
import { RoleSchema } from './me';

/**
 * The school's choices on sessions and sign-in (SEC-3, SEC-5): `idleMinutes` without use close a
 * session (60 at first); `freshMinutes`, how recent the sign-in must be for the sensitive
 * actions (15 at first: sign-in methods, roles, the principal's handover); after
 * `lockoutThreshold` wrong passwords in a row (5) the account waits `lockoutSeconds` (60),
 * doubled at every further failure, from any address; `lockoutNoticeRoles` are told besides the
 * person (the secretary at first). Written by the presidenza.
 */
export const SessionSettingsSchema = z.object({
  idleMinutes: z.number().int().min(5).max(720),
  freshMinutes: z.number().int().min(1).max(240),
  lockoutThreshold: z.number().int().min(3).max(50),
  lockoutSeconds: z.number().int().min(10).max(3600),
  lockoutNoticeRoles: z.array(RoleSchema).max(20),
});
export type SessionSettings = z.infer<typeof SessionSettingsSchema>;

/**
 * One of my open sessions (a device), never its token: when and how I signed in, when it was
 * last used, the browser it says it is, whether it is the one of this request.
 */
export const MySessionSchema = z.object({
  id: z.string(),
  signInMethod: z.string(),
  signedInAt: z.string(),
  lastUsedAt: z.string(),
  expiresAt: z.string(),
  userAgent: z.string().nullable(),
  current: z.boolean(),
});
export type MySession = z.infer<typeof MySessionSchema>;
export const MySessionListSchema = z.array(MySessionSchema);

/** How many sessions were closed. */
export const SessionsClosedSchema = z.object({ closed: z.number().int().min(0) });
export type SessionsClosed = z.infer<typeof SessionsClosedSchema>;

/** «Esci da tutti i dispositivi»: `keepCurrent` keeps this one open (false at first). */
export const CloseMySessionsSchema = z.object({ keepCurrent: z.boolean().default(false) });
export type CloseMySessions = z.infer<typeof CloseMySessionsSchema>;

/** The presidenza closes every session of a member, with the reason (in `audit_log`). */
export const CloseMemberSessionsSchema = z.object({ reason: z.string().trim().min(3).max(500) });
export type CloseMemberSessions = z.infer<typeof CloseMemberSessionsSchema>;

/**
 * The name a person shows, changed by the office of the school (SEC-6), never by the person:
 * messages and circulars already sent keep the name they were sent with.
 */
export const SetDisplayNameSchema = z.object({
  displayName: z.string().trim().min(2).max(120),
  reason: z.string().trim().min(3).max(500),
});
export type SetDisplayName = z.infer<typeof SetDisplayNameSchema>;
