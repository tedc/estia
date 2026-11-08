import { memberships, principalDelegations, type TenantTransaction } from '@registro/db';
import {
  type DelegableCapability,
  delegationInForce,
  type PrincipalDelegation,
  type Role,
} from '@registro/domain';
import { and, eq, gte, isNull, lte, or } from 'drizzle-orm';
import type { SchoolContext } from '../school-context/school-context';
import { delegationPolicyOf } from '../school-settings/criteria';

/**
 * The principal's delegation of `capability` in force for the person acting, on `on` (PERS-5),
 * by the school's policy; null when there is none. Read in the transaction of the act it allows.
 */
export async function delegationOf(
  tx: TenantTransaction,
  ctx: SchoolContext,
  capability: DelegableCapability,
  on: string,
): Promise<PrincipalDelegation | null> {
  const rows = await tx
    .select()
    .from(principalDelegations)
    .where(
      and(
        eq(principalDelegations.delegateId, ctx.userId),
        eq(principalDelegations.capability, capability),
        lte(principalDelegations.startsOn, on),
        gte(principalDelegations.endsOn, on),
        isNull(principalDelegations.cancelledAt),
      ),
    );
  if (rows.length === 0) return null;
  return delegationInForce(
    rows.map((r) => ({
      id: r.id,
      delegateId: r.delegateId,
      capability: r.capability,
      startsOn: r.startsOn,
      endsOn: r.endsOn,
      cancelled: r.cancelledAt !== null,
      protocolSignature: r.protocolSignature,
    })),
    { userId: ctx.userId, roles: ctx.effectiveRoles },
    capability,
    on,
    await delegationPolicyOf(tx),
  );
}

/** The roles a person holds in the school at some point between two dates (inclusive). */
export async function rolesBetween(
  tx: TenantTransaction,
  userId: string,
  from: string,
  to: string,
): Promise<Role[]> {
  const rows = await tx
    .select({ role: memberships.role })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, userId),
        or(isNull(memberships.startsOn), lte(memberships.startsOn, to)),
        or(isNull(memberships.endsOn), gte(memberships.endsOn, from)),
      ),
    );
  return rows.map((r) => r.role);
}
