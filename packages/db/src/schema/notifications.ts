import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { tenantColumns, tenantKey } from './columns';
import { notificationChannelEnum, notificationKindEnum, notificationModeEnum } from './enums';
import { users } from './users';

/**
 * The outbox: one notification to deliver to one person on one channel, queued in the same
 * transaction as the act it is about. A worker delivers it (not yet: docs/gaps.md). It carries
 * the kind and the id of the act, not its content: the worker reads that through the API rules.
 */
export const notificationOutbox = pgTable(
  'notification_outbox',
  {
    ...tenantColumns(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    kind: notificationKindEnum('kind').notNull(),
    channel: notificationChannelEnum('channel').notNull(),
    // The act: a grade, an attendance event, a note, a communication…
    targetId: text('target_id').notNull(),
    studentId: text('student_id'),
    // `immediate`, or `digest` with the local day of the daily digest it goes in.
    mode: notificationModeEnum('mode').notNull(),
    digestOn: date('digest_on'),
    // Not before this instant: a reminder (MEE-3, the day before a meeting). Null = at once.
    scheduledFor: timestamp('scheduled_for', { withTimezone: true }),
    status: text('status').notNull().default('pending'),
    attempts: smallint('attempts').notNull().default(0),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    lastError: text('last_error'),
  },
  (t) => [
    tenantKey('notification_outbox', t),
    index('notification_outbox_pending_idx')
      .on(t.status, t.mode, t.digestOn)
      .where(sql`${t.status} = 'pending'`),
    index('notification_outbox_user_idx').on(t.userId),
    index('notification_outbox_target_idx').on(t.targetId),
    check(
      'notification_outbox_status_check',
      sql`${t.status} in ('pending', 'sent', 'failed', 'skipped')`,
    ),
    check(
      'notification_outbox_mode_check',
      sql`(${t.mode} = 'immediate' and ${t.digestOn} is null) or (${t.mode} = 'digest' and ${t.digestOn} is not null)`,
    ),
  ],
);

/** A person's choice for one kind on one channel; without a row the default applies. */
export const notificationPreferences = pgTable(
  'notification_preferences',
  {
    schoolId: tenantColumns().schoolId,
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    kind: notificationKindEnum('kind').notNull(),
    channel: notificationChannelEnum('channel').notNull(),
    mode: notificationModeEnum('mode').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.schoolId, t.userId, t.kind, t.channel] })],
);

/**
 * A browser where a person wants the push notifications of the school (NOT-3): what
 * `PushManager.subscribe()` gives, saved through the API. Not an act: the person or the push
 * service ends it (`revoked_at`), the row stays. One live row per endpoint and school, so a
 * browser handed to someone else stops receiving the first person's notifications.
 */
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    ...tenantColumns(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    // The address of the push service for this browser: https, on a known service.
    endpoint: text('endpoint').notNull(),
    // The browser's keys for the encryption of the payload (RFC 8291), base64url.
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    // `user` (turned off), `expired` (the service said 404/410), `replaced` (another person),
    // `access_ended` (the person has no membership in force in the school any more, SEC-20).
    revokedReason: text('revoked_reason'),
  },
  (t) => [
    tenantKey('push_subscriptions', t),
    uniqueIndex('push_subscriptions_live_endpoint_unique')
      .on(t.schoolId, t.endpoint)
      .where(sql`${t.revokedAt} is null`),
    index('push_subscriptions_user_idx').on(t.userId),
    check(
      'push_subscriptions_endpoint_check',
      sql`${t.endpoint} like 'https://%' and length(${t.endpoint}) <= 1024 and length(${t.p256dh}) between 80 and 100 and length(${t.auth}) between 16 and 32`,
    ),
    check(
      'push_subscriptions_revoked_check',
      sql`(${t.revokedAt} is null and ${t.revokedReason} is null) or (${t.revokedAt} is not null and ${t.revokedReason} is not null and ${t.revokedReason} in ('user', 'expired', 'replaced', 'access_ended'))`,
    ),
  ],
);

/**
 * The school's choice for one kind on one channel (CONF-3), for whoever has not chosen: without a
 * row the register's suggestion applies. Changed by the presidenza, every change in audit_log.
 */
export const schoolNotificationDefaults = pgTable(
  'school_notification_defaults',
  {
    schoolId: tenantColumns().schoolId,
    kind: notificationKindEnum('kind').notNull(),
    channel: notificationChannelEnum('channel').notNull(),
    mode: notificationModeEnum('mode').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.schoolId, t.kind, t.channel] })],
);
