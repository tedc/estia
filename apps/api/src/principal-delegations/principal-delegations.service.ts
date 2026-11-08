import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  GivePrincipalDelegation,
  PrincipalDelegation,
} from '@registro/contracts';
import { principalDelegations, users } from '@registro/db';
import {
  checkDelegation,
  type DelegationRefusal,
  isEligibleDelegate,
  newId,
  type Role,
} from '@registro/domain';
import { desc, eq } from 'drizzle-orm';
import { hasCapability, requireAnyRole, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { delegationPolicyOf } from '../school-settings/criteria';
import { rolesBetween } from './in-force';

const REFUSALS: Record<DelegationRefusal, string> = {
  dates_out_of_order: 'La fine non può precedere l’inizio.',
  delegate_not_eligible:
    'La scuola non prevede deleghe a questa persona: va scelta tra i ruoli indicati nei parametri.',
  own_delegation: 'Il dirigente non delega a se stesso.',
  protocol_required: 'La scuola chiede il numero di protocollo dell’atto di delega.',
};

/**
 * The principal's delegations (D.Lgs. 165/2001, art. 25, c. 5, PERS-5): given in writing, with
 * dates, to a person the school allows; revoked by cancellation. Only the principal gives and
 * revokes them; the presidenza reads them, the delegate reads his own.
 */
@Injectable()
export class PrincipalDelegationsService {
  constructor(private readonly actions: SchoolActions) {}

  give(ctx: SchoolContext, input: GivePrincipalDelegation): Promise<CreatedResponse> {
    requireAnyRole(ctx, ['principal']);
    const id = newId('principalDelegation');
    return this.actions.write(ctx, async (tx) => {
      const roles = await rolesBetween(tx, input.delegateId, input.startsOn, input.endsOn);
      if (roles.length === 0) throw notFound('member_not_found', 'Persona non della scuola.');
      const draft = { ...input, protocolSignature: input.protocolSignature ?? null };
      const check = checkDelegation(draft, ctx.userId, roles, await delegationPolicyOf(tx));
      if (!check.ok)
        throw (check.reason === 'dates_out_of_order' ? badRequest : unprocessable)(
          check.reason,
          REFUSALS[check.reason],
        );
      await tx.insert(principalDelegations).values({
        id,
        schoolId: ctx.schoolId,
        principalId: ctx.userId,
        delegateId: input.delegateId,
        capability: input.capability,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        protocolSignature: draft.protocolSignature,
      });
      return {
        result: { id },
        record: {
          action: 'principal_delegation.give',
          targetId: id,
          details: {
            delegateId: input.delegateId,
            capability: input.capability,
            startsOn: input.startsOn,
            endsOn: input.endsOn,
            protocol: draft.protocolSignature,
          },
        },
      };
    });
  }

  /** Revokes a delegation: from now on it is no longer in force; what was decided stays. */
  revoke(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, ['principal']);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select({ cancelledAt: principalDelegations.cancelledAt })
        .from(principalDelegations)
        .where(eq(principalDelegations.id, id));
      if (!row) throw notFound('delegation_not_found', 'Delega inesistente.');
      if (row.cancelledAt) throw unprocessable('already_cancelled', 'La delega è già revocata.');
      await tx
        .update(principalDelegations)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(principalDelegations.id, id));
      return {
        result: { id },
        record: { action: 'principal_delegation.revoke', targetId: id, details: {} },
      };
    });
  }

  /** Every delegation, newest first: the presidenza reads them (delegates are among it). */
  list(ctx: SchoolContext): Promise<PrincipalDelegation[]> {
    if (!hasCapability(ctx, 'presidenza'))
      throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
    const today = todayInItaly();
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({ d: principalDelegations, delegateName: users.displayName })
        .from(principalDelegations)
        .innerJoin(users, eq(users.id, principalDelegations.delegateId))
        .orderBy(desc(principalDelegations.createdAt));
      // In force as a decision would see it (delegationOf): dates, not revoked, and the delegate
      // still in a role the school allows today.
      const policy = await delegationPolicyOf(tx);
      const rolesToday = new Map<string, Role[]>();
      for (const { d } of rows)
        if (!rolesToday.has(d.delegateId))
          rolesToday.set(d.delegateId, await rolesBetween(tx, d.delegateId, today, today));
      return rows.map(({ d, delegateName }) => ({
        id: d.id,
        principalId: d.principalId,
        delegateId: d.delegateId,
        delegateName,
        capability: d.capability,
        startsOn: d.startsOn,
        endsOn: d.endsOn,
        protocolSignature: d.protocolSignature,
        inForce:
          d.cancelledAt === null &&
          d.startsOn <= today &&
          today <= d.endsOn &&
          isEligibleDelegate(rolesToday.get(d.delegateId) ?? [], policy),
        createdAt: d.createdAt.toISOString(),
        cancellation: cancellationOf(d),
      }));
    });
  }
}
