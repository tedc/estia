import { z } from 'zod';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const NOTIFICATION_KINDS = [
  'grade',
  'absence',
  'note',
  'communication',
  'meeting',
  'consent_request',
  'message',
  'payment',
  /** The first access of a person added without a password: a link to choose it. */
  'invitation',
  'appointment',
  'substitution',
  'staff_request',
  'staff_certificate',
] as const;
export const NOTIFICATION_CHANNELS = ['email', 'push'] as const;
export const NOTIFICATION_MODES = ['immediate', 'digest', 'off'] as const;

export const NotificationPreferenceSchema = z.object({
  kind: z.enum(NOTIFICATION_KINDS),
  channel: z.enum(NOTIFICATION_CHANNELS),
  mode: z.enum(NOTIFICATION_MODES),
});

export const NotificationSchema = z.object({
  id: z.string(),
  kind: z.enum(NOTIFICATION_KINDS),
  channel: z.enum(NOTIFICATION_CHANNELS),
  targetId: z.string(),
  studentId: z.string().nullable(),
  mode: z.enum(NOTIFICATION_MODES),
  digestOn: z.string().nullable(),
  /** Not sent before this instant: a reminder, e.g. the day before a meeting (MEE-3). */
  scheduledFor: z.string().nullable(),
  status: z.enum(['pending', 'sent', 'failed', 'skipped']),
  createdAt: z.string(),
});

/**
 * The school's mode for one kind and channel, for whoever has not chosen (CONF-3), with the
 * register's suggestion next to it. The invitation is not a choice and is never listed.
 */
export const SchoolNotificationDefaultSchema = NotificationPreferenceSchema.extend({
  registerMode: z.enum(NOTIFICATION_MODES),
});

/** The presidenza sets one or more kinds and channels at once; the others stay as they are. */
export const SaveSchoolNotificationDefaultsSchema = z.object({
  defaults: z
    .array(
      NotificationPreferenceSchema.extend({
        kind: z.enum(NOTIFICATION_KINDS).exclude(['invitation']),
      }),
    )
    .min(1)
    .max(NOTIFICATION_KINDS.length * NOTIFICATION_CHANNELS.length)
    .refine(
      (d) => new Set(d.map((p) => `${p.kind}:${p.channel}`)).size === d.length,
      'each kind and channel once',
    ),
});

export type NotificationPreference = z.infer<typeof NotificationPreferenceSchema>;
export type SchoolNotificationDefault = z.infer<typeof SchoolNotificationDefaultSchema>;
export type SaveSchoolNotificationDefaults = z.infer<typeof SaveSchoolNotificationDefaultsSchema>;
export type Notification = z.infer<typeof NotificationSchema>;
