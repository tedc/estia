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
  status: z.enum(['pending', 'sent', 'failed', 'skipped']),
  createdAt: z.string(),
});

export type NotificationPreference = z.infer<typeof NotificationPreferenceSchema>;
export type Notification = z.infer<typeof NotificationSchema>;
