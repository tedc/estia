import type { Capability } from './permissions';
import type { Role } from './vocabulary';

/**
 * Delegations of the principal (D.Lgs. 165/2001, art. 25, c. 5): in writing, to a named person,
 * for one power and between two dates. While a delegation is in force the delegate exercises that
 * power like the principal, who keeps it. An act: it is revoked by cancellation, never edited.
 */

/** The powers of the principal the register lets him delegate. Values are added, never renamed. */
export const DELEGABLE_CAPABILITIES = [
  'staff_requests.decide_teachers',
] as const satisfies readonly Capability[];
export type DelegableCapability = (typeof DELEGABLE_CAPABILITIES)[number];

/** The roles a school may allow to receive a delegation: the vicario and the collaborators. */
export const DELEGATE_ROLES = [
  'vice_principal',
  'ds_collaborator',
] as const satisfies readonly Role[];
export type DelegateRole = (typeof DELEGATE_ROLES)[number];

/**
 * The school's choice about the principal's delegations: which roles may receive one (the
 * vicario only, by default) and whether the act must carry its protocol number.
 */
export interface DelegationPolicy {
  delegateRoles: readonly DelegateRole[];
  protocolRequired: boolean;
}

/** The register's starting point: to the vicario, protocol number optional. */
export const DEFAULT_DELEGATION_POLICY: DelegationPolicy = {
  delegateRoles: ['vice_principal'],
  protocolRequired: false,
};

/** A delegation as the rules need it. */
export interface PrincipalDelegation {
  id: string;
  delegateId: string;
  capability: string;
  startsOn: string;
  endsOn: string;
  /** Revoked (cancelled): no longer in force on any day. */
  cancelled: boolean;
  /** The protocol number of the act, cited by what the delegate signs. */
  protocolSignature?: string | null;
}

export interface PrincipalDelegationDraft {
  delegateId: string;
  capability: DelegableCapability;
  startsOn: string;
  endsOn: string;
  protocolSignature: string | null;
}

export type DelegationRefusal =
  | 'dates_out_of_order'
  | 'delegate_not_eligible'
  | 'own_delegation'
  | 'protocol_required';

/**
 * Whether the principal (`principalId`) may give this delegation to a person with
 * `delegateRoles`, by the school's policy. The dates are inclusive.
 */
export function checkDelegation(
  draft: PrincipalDelegationDraft,
  principalId: string,
  delegateRoles: readonly Role[],
  policy: DelegationPolicy,
): { ok: true } | { ok: false; reason: DelegationRefusal } {
  if (draft.endsOn < draft.startsOn) return { ok: false, reason: 'dates_out_of_order' };
  if (draft.delegateId === principalId) return { ok: false, reason: 'own_delegation' };
  if (!isEligibleDelegate(delegateRoles, policy))
    return { ok: false, reason: 'delegate_not_eligible' };
  if (policy.protocolRequired && !draft.protocolSignature?.trim())
    return { ok: false, reason: 'protocol_required' };
  return { ok: true };
}

/** Whether a person with these roles may hold a delegation of the principal in this school. */
export function isEligibleDelegate(roles: readonly Role[], policy: DelegationPolicy): boolean {
  if (roles.includes('principal')) return false;
  return roles.some((r) => (policy.delegateRoles as readonly Role[]).includes(r));
}

/**
 * The delegation of `capability` in force for this person on `on`, if any: not revoked, `on`
 * between its dates, and the person still in a role the school allows to receive one (a vicario
 * who is no longer vicario does not act on an old delegation). The latest one when several.
 */
export function delegationInForce(
  delegations: readonly PrincipalDelegation[],
  person: { userId: string; roles: readonly Role[] },
  capability: DelegableCapability,
  on: string,
  policy: DelegationPolicy,
): PrincipalDelegation | null {
  if (!isEligibleDelegate(person.roles, policy)) return null;
  const inForce = delegations.filter(
    (d) =>
      !d.cancelled &&
      d.delegateId === person.userId &&
      d.capability === capability &&
      d.startsOn <= on &&
      on <= d.endsOn,
  );
  return inForce.sort((a, b) => (a.startsOn < b.startsOn ? 1 : -1))[0] ?? null;
}
