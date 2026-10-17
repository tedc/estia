import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/** The tenant. Every tenant-scoped table references it and is protected by RLS on `school_id`. */
export const schools = pgTable('schools', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // Codice meccanografico (MIUR), e.g. FIRH01000A.
  ministryCode: text('ministry_code').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
