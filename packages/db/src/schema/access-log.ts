import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * The sign-in events (SEC-11): accesses that succeeded or failed, an identity (SPID, CIE) linked
 * to a person, a password chosen, a session closed. Global like `users`: a sign-in happens before
 * a school is chosen. Written only by `registro_auth`, append-only; the application reads the
 * rows of the people with a membership in the current school, never the attempts on an unknown
 * email. No email in clear: its keyed hash, to tie the failures on one address together.
 */
export const accessLog = pgTable(
  'access_log',
  {
    id: text('id').primaryKey(),
    // Null when the email of a failed attempt belongs to nobody.
    userId: text('user_id'),
    // sign_in | sign_in_failed | identity_linked | password_set | password_link_requested | sign_out
    event: text('event').notNull(),
    // password | spid | cie, when known.
    method: text('method'),
    emailHash: text('email_hash'),
    ipAddress: text('ip_address'),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('access_log_user_time_idx').on(t.userId, t.occurredAt)],
);
