import type { Audience } from '@registro/contracts';
import { staffAssignments, type TenantTransaction } from '@registro/db';
import type { Publisher, PublishPolicy } from '@registro/domain';
import { and, eq, gte, isNull, lte, or } from 'drizzle-orm';
import {
  hasAnyRole,
  isAdmin,
  isClassCoordinator,
  STAFF_ROLES,
  teachesClass,
} from '../common/access';
import type { SchoolContext } from '../school-context/school-context';

/**
 * What `mayPublish` needs to know about who is publishing to `audience` today. Only the facts the
 * school's rule for that scope asks about are looked up.
 */
export async function publisherFor(
  tx: TenantTransaction,
  ctx: SchoolContext,
  audience: Audience,
  policy: PublishPolicy,
  today: string,
): Promise<Publisher> {
  const publisher: Publisher = {
    isAdmin: isAdmin(ctx),
    isStaff: hasAnyRole(ctx, STAFF_ROLES),
    teachesClass: false,
  };
  if (publisher.isAdmin || !publisher.isStaff) return publisher;
  if (audience.scope === 'class') {
    const teacher = hasAnyRole(ctx, ['teacher', 'class_coordinator']);
    if (policy.class === 'class_teachers')
      publisher.teachesClass =
        teacher && (await teachesClass(tx, ctx.userId, audience.classGroupId, today));
    if (policy.class === 'coordinator')
      publisher.coordinatesClass = await isClassCoordinator(tx, ctx, audience.classGroupId, today);
  }
  if (audience.scope === 'campus' && policy.campus === 'site_head')
    publisher.headsCampus = await headsCampus(tx, ctx.userId, audience.campusId, today);
  return publisher;
}

/** Holds a standing incarico of head of the plesso (`site_head` in the organigram) on `date`. */
export async function headsCampus(
  tx: TenantTransaction,
  userId: string,
  campusId: string,
  date: string,
): Promise<boolean> {
  const rows = await tx
    .select({ id: staffAssignments.id })
    .from(staffAssignments)
    .where(
      and(
        eq(staffAssignments.userId, userId),
        eq(staffAssignments.kind, 'site_head'),
        eq(staffAssignments.campusId, campusId),
        isNull(staffAssignments.cancelledAt),
        lte(staffAssignments.startsOn, date),
        or(isNull(staffAssignments.endsOn), gte(staffAssignments.endsOn, date)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}
