import { auditLog, type Database, withTenant } from '@registro/db';
import { type Id, newId } from '@registro/domain';
import { sql } from 'drizzle-orm';
import type { AuthEvent } from './auth';

/**
 * Writes an event of sign-in in `audit_log` of every school where the person has a role today:
 * sign-in knows no school, and each school must see what happened to the accounts of its people
 * (an identity linked, a second factor turned off). A person without a role anywhere has no
 * school to tell.
 */
export function authAuditWriter(db: Database) {
  return async (event: AuthEvent): Promise<void> => {
    const result = await db.execute<{ school_id: string }>(
      sql`select distinct school_id from registro_memberships_of(${event.userId})`,
    );
    for (const { school_id: schoolId } of result.rows)
      await withTenant(db, schoolId as Id<'school'>, (tx) =>
        tx.insert(auditLog).values({
          id: newId('audit'),
          schoolId,
          actorId: event.userId,
          actorKind: 'human',
          action: event.action,
          targetId: event.userId,
          details: event.details ?? {},
        }),
      );
  };
}
