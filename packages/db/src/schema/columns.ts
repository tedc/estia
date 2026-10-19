import { type AnyPgColumn, foreignKey, text, timestamp, unique } from 'drizzle-orm/pg-core';
import { schools } from './schools';

/**
 * Columns every tenant-scoped table starts with. `schoolId` is what RLS filters on
 * (packages/db/drizzle/0001_rls.sql and later migrations).
 */
export function tenantColumns() {
  return {
    id: text('id').primaryKey(),
    schoolId: text('school_id')
      .notNull()
      .references(() => schools.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  };
}

/**
 * Register entries are acts: they are never deleted or edited, only cancelled once, with who,
 * when and why. The application role may UPDATE these three columns and nothing else, and a
 * trigger refuses un-cancelling (migration 0003).
 */
export function cancellationColumns() {
  return {
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledBy: text('cancelled_by'),
    cancellationReason: text('cancellation_reason'),
  };
}

/** `(school_id, id)` must be unique so other tables can reference it together with the school. */
export function tenantKey(name: string, table: { schoolId: AnyPgColumn; id: AnyPgColumn }) {
  return unique(`${name}_school_id_id_unique`).on(table.schoolId, table.id);
}

/**
 * Foreign key that includes the school: a row can only point at a row of its own school.
 * Plain foreign keys bypass RLS, so without this a grade of school A could reference a
 * student of school B.
 */
export function sameSchool(
  name: string,
  from: { schoolId: AnyPgColumn; column: AnyPgColumn },
  to: { schoolId: AnyPgColumn; id: AnyPgColumn },
) {
  return foreignKey({
    name,
    columns: [from.schoolId, from.column],
    foreignColumns: [to.schoolId, to.id],
  });
}
