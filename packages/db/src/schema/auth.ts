import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { users } from './users';

// Tables owned by Better Auth (apps/api/src/auth). Global like `users`; only `registro_auth`
// can read them, the application role has no grant at all.

export const authSessions = pgTable(
  'auth_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    // password | spid | cie: decides which roles the session may act in.
    signInMethod: text('sign_in_method').notNull(),
    // totp | backup_code: how a password session proved the second factor (SEC-4); null when it
    // did not, and always null for SPID and CIE, which have two factors of their own.
    secondFactor: text('second_factor'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('auth_sessions_user_idx').on(t.userId)],
);

export const authAccounts = pgTable(
  'auth_accounts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    // Password hash for the "credential" provider.
    password: text('password'),
    // A password someone else chose (SEC-2): set, it no longer signs in, and the person chooses
    // a new one from an invitation, which clears it. Never the password of the person.
    passwordInvalidatedAt: timestamp('password_invalidated_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('auth_accounts_user_idx').on(t.userId),
    // One SPID and one CIE identity per person (SEC-1): a new one replaces the old.
    uniqueIndex('auth_accounts_one_identity_idx')
      .on(t.userId, t.providerId)
      .where(sql`${t.providerId} in ('spid', 'cie')`),
  ],
);

export const authVerifications = pgTable('auth_verifications', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * The authenticator app of a person (SEC-4, Better Auth's two-factor plugin): the TOTP secret
 * and the recovery codes, both encrypted with the auth secret. One per person.
 */
export const authTwoFactors = pgTable('auth_two_factors', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  secret: text('secret').notNull(),
  backupCodes: text('backup_codes').notNull(),
  // False until the person types the first code: an app set up and never confirmed asks nothing.
  verified: boolean('verified').notNull().default(true),
  failedVerificationCount: integer('failed_verification_count').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * The windows of Better Auth's limit per address (SEC-3), in the database so every API instance
 * shares them: one row per address and path, counted and reset in one statement
 * (apps/api/src/auth/rate-limit-storage.ts).
 */
export const authRateLimits = pgTable('auth_rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  windowStartedAt: timestamp('window_started_at', { withTimezone: true }).notNull(),
});

/**
 * Failed passwords per account (SEC-3), by the email typed, whether a person has it or not: the
 * same answer for both. The wait grows with the failures and is the same from any address.
 */
export const authSignInFailures = pgTable('auth_sign_in_failures', {
  email: text('email').primaryKey(),
  failures: integer('failures').notNull(),
  lastFailedAt: timestamp('last_failed_at', { withTimezone: true }).notNull(),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
});
