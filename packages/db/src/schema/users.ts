import { boolean, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * A person who signs in. Global, not per school: one person can be a teacher in one school and
 * a parent in another. The application sees only users with a membership in the current school;
 * sign-in itself runs as `registro_auth` (docs/architecture.md › Autenticazione).
 */
export const users = pgTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  displayName: text('display_name').notNull(),
  image: text('image'),
  // Codice fiscale: the identifier SPID and CIE guarantee. Never logged.
  taxCode: text('tax_code').unique(),
  // A second factor after the password (SEC-4): Better Auth's two-factor plugin sets it when the
  // person confirms an authenticator app, and clears it when they turn it off.
  twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
