import { numeric, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/** The tenant. Every tenant-scoped table references it and is protected by RLS on `school_id`. */
export const schools = pgTable('schools', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // Codice meccanografico (MIUR), e.g. FIRH01000A.
  ministryCode: text('ministry_code').notNull().unique(),
  // What "+" and "-" add to or take from a grade: decided by the collegio docenti.
  gradePlusValue: numeric('grade_plus_value', { precision: 3, scale: 2 }).notNull().default('0.25'),
  gradeMinusValue: numeric('grade_minus_value', { precision: 3, scale: 2 })
    .notNull()
    .default('0.25'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
