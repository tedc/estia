import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * A person who signs in. Global, not per school: one person can be a teacher in one school and
 * a parent in another. The application sees only users with a membership in the current school.
 */
export const users = pgTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
