import { auditLog, type Database, notificationOutbox, withTenant } from '@registro/db';
import { type Id, newId } from '@registro/domain';
import { and, eq, sql } from 'drizzle-orm';
import { unprocessable } from '../common/api-errors';

/**
 * Queues for the person an invitation to choose their password again, by email (SEC-4): the
 * link proves they own the mailbox, and after it a session with the password alone may set up
 * the first authenticator app (`ENROLLMENT_LINK_PREFIX`, src/auth/auth.ts). Whoever asks it with
 * a stolen password only sends a link to the person's mailbox, which tells them. The outbox and
 * `audit_log` belong to a school: the first one where the person has a role today.
 */
export async function queueEnrollmentLink(
  db: Database,
  userId: string,
): Promise<{ queued: boolean }> {
  const result = await db.execute<{ school_id: string }>(
    sql`select distinct school_id from registro_memberships_of(${userId}) order by school_id`,
  );
  const schoolId = result.rows[0]?.school_id;
  if (!schoolId)
    throw unprocessable(
      'no_school',
      'Non hai un ruolo in nessuna scuola: il collegamento lo manda la segreteria quando ti aggiunge.',
    );
  return withTenant(db, schoolId as Id<'school'>, async (tx) => {
    const [waiting] = await tx
      .select({ id: notificationOutbox.id })
      .from(notificationOutbox)
      .where(
        and(
          eq(notificationOutbox.userId, userId),
          eq(notificationOutbox.kind, 'invitation'),
          eq(notificationOutbox.status, 'pending'),
        ),
      )
      .limit(1);
    if (waiting) return { queued: false };
    await tx.insert(notificationOutbox).values({
      id: newId('notification'),
      schoolId,
      userId,
      kind: 'invitation',
      channel: 'email',
      targetId: userId,
      mode: 'immediate',
    });
    await tx.insert(auditLog).values({
      id: newId('audit'),
      schoolId,
      actorId: userId,
      actorKind: 'human',
      action: 'second_factor.enrollment_link',
      targetId: userId,
      details: {},
    });
    return { queued: true };
  });
}
