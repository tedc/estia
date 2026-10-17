import { index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { schools } from './schools';

/**
 * Append-only record of who did what. Required by ISO 27001 and by the AI Act for AI-assisted
 * actions; the application role can INSERT and SELECT here, never UPDATE or DELETE.
 */
export const auditLog = pgTable(
  'audit_log',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id')
      .notNull()
      .references(() => schools.id),
    actorId: text('actor_id'),
    // "human" | "agent" | "system": who acted, for AI Act traceability.
    actorKind: text('actor_kind').notNull(),
    action: text('action').notNull(),
    targetId: text('target_id'),
    details: jsonb('details').notNull().default({}),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('audit_log_school_time_idx').on(table.schoolId, table.occurredAt)],
);
