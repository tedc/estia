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
  'plan_to_sign',
  'plan_deadline',
  'account_notice',
  /** Too many wrong passwords on the account: sign-in waits a while (SEC-3). */
  'sign_in_lockout',
  'mad_limit',
] as const;
export const NOTIFICATION_CHANNELS = ['email', 'push'] as const;
export const NOTIFICATION_MODES = ['immediate', 'digest', 'off'] as const;
/** What a push says on the lock screen: the kind of news, or only that there is news (NOT-3). */
export const PUSH_DETAILS = ['kind', 'generic'] as const;

const base64url = (min: number, max: number) =>
  z
    .string()
    .min(min)
    .max(max)
    .regex(/^[A-Za-z0-9_-]+=*$/, 'base64url');

/**
 * A browser's subscription to the push notifications of the school, as
 * `PushSubscription.toJSON()` gives it: the endpoint of the push service and the browser's keys.
 */
export const SavePushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(1024).startsWith('https://'),
  keys: z.object({
    /** The browser's P-256 public key, uncompressed (65 bytes). */
    p256dh: base64url(80, 100),
    /** The browser's authentication secret (16 bytes). */
    auth: base64url(16, 32),
  }),
});

/** The browser that no longer wants the school's push notifications. */
export const RemovePushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(1024),
});

/**
 * Push on this deployment: the server's VAPID public key the browser subscribes with (null when
 * push is off) and my browsers still subscribed in this school, by endpoint.
 */
export const PushSubscriptionsSchema = z.object({
  publicKey: z.string().nullable(),
  subscriptions: z.array(z.object({ id: z.string(), endpoint: z.string(), createdAt: z.string() })),
});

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
        kind: z.enum(NOTIFICATION_KINDS).exclude(['invitation', 'account_notice']),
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
export type SavePushSubscription = z.infer<typeof SavePushSubscriptionSchema>;
export type RemovePushSubscription = z.infer<typeof RemovePushSubscriptionSchema>;
export type PushSubscriptions = z.infer<typeof PushSubscriptionsSchema>;
