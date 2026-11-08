import type { TenantTransaction } from '@registro/db';
import {
  type PrincipalDelegation,
  type StaffDecisionGround,
  staffApplicantGroup,
  staffDecisionGround,
} from '@registro/domain';
import { delegationOf, rolesBetween } from '../principal-delegations/in-force';
import type { SchoolContext } from '../school-context/school-context';

/**
 * On what ground the person acting may decide a request, on `on`: the role fixed on it by the
 * school's choice (CONF-1), the applicant's group and a dated delegation of the principal in force
 * (PERS-5). `ground` null: not this person's decision. The decision and the request's attachments
 * (PERS-2) read the same rule.
 */
export async function decisionGroundOf(
  tx: TenantTransaction,
  ctx: SchoolContext,
  request: { deciderRole: string; applicantId: string },
  on: string,
): Promise<{ ground: StaffDecisionGround | null; delegation: PrincipalDelegation | null }> {
  const delegation = await delegationOf(tx, ctx, 'staff_requests.decide_teachers', on);
  const applicantGroup = staffApplicantGroup(await rolesBetween(tx, request.applicantId, on, on));
  const ground = staffDecisionGround(
    { deciderRole: request.deciderRole, applicantGroup },
    { roles: ctx.effectiveRoles, delegated: delegation !== null },
  );
  return { ground, delegation };
}
