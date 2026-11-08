import { describe, expect, it } from 'vitest';
import {
  checkDelegation,
  DEFAULT_DELEGATION_POLICY,
  delegationInForce,
  type PrincipalDelegation,
  type PrincipalDelegationDraft,
} from './delegations';
import { staffApplicantGroup, staffDecisionGround } from './staff-requests';

const draft = (extra: Partial<PrincipalDelegationDraft> = {}): PrincipalDelegationDraft => ({
  delegateId: 'usr_vicario',
  capability: 'staff_requests.decide_teachers',
  startsOn: '2026-11-01',
  endsOn: '2026-12-31',
  protocolSignature: null,
  ...extra,
});

describe('principal delegations', () => {
  it('goes to the vicario by default, with dates in order', () => {
    expect(
      checkDelegation(draft(), 'usr_ds', ['vice_principal'], DEFAULT_DELEGATION_POLICY),
    ).toEqual({ ok: true });
    expect(
      checkDelegation(
        draft({ endsOn: '2026-10-31' }),
        'usr_ds',
        ['vice_principal'],
        DEFAULT_DELEGATION_POLICY,
      ),
    ).toEqual({ ok: false, reason: 'dates_out_of_order' });
    expect(
      checkDelegation(draft(), 'usr_ds', ['ds_collaborator', 'teacher'], DEFAULT_DELEGATION_POLICY),
    ).toEqual({ ok: false, reason: 'delegate_not_eligible' });
    expect(
      checkDelegation(
        draft({ delegateId: 'usr_ds' }),
        'usr_ds',
        ['principal'],
        DEFAULT_DELEGATION_POLICY,
      ),
    ).toEqual({ ok: false, reason: 'own_delegation' });
  });

  it('follows the school: a collaborator may receive one, the protocol may be required', () => {
    const policy = {
      delegateRoles: ['vice_principal', 'ds_collaborator'] as const,
      protocolRequired: true,
    };
    expect(checkDelegation(draft(), 'usr_ds', ['ds_collaborator'], policy)).toEqual({
      ok: false,
      reason: 'protocol_required',
    });
    expect(
      checkDelegation(
        draft({ protocolSignature: '0000042/2026' }),
        'usr_ds',
        ['ds_collaborator'],
        policy,
      ),
    ).toEqual({ ok: true });
  });

  it('is in force between its dates, unless revoked or the delegate left the role', () => {
    const delegations: PrincipalDelegation[] = [
      {
        id: 'pdl_old',
        delegateId: 'usr_vicario',
        capability: 'staff_requests.decide_teachers',
        startsOn: '2026-09-01',
        endsOn: '2026-10-31',
        cancelled: false,
      },
      {
        id: 'pdl_revoked',
        delegateId: 'usr_vicario',
        capability: 'staff_requests.decide_teachers',
        startsOn: '2026-11-01',
        endsOn: '2026-11-30',
        cancelled: true,
      },
    ];
    const vicario = { userId: 'usr_vicario', roles: ['vice_principal'] as const };
    const on = (day: string) =>
      delegationInForce(
        delegations,
        vicario,
        'staff_requests.decide_teachers',
        day,
        DEFAULT_DELEGATION_POLICY,
      )?.id ?? null;
    expect(on('2026-09-01')).toBe('pdl_old');
    expect(on('2026-10-31')).toBe('pdl_old');
    expect(on('2026-11-02')).toBeNull();
    expect(
      delegationInForce(
        delegations,
        { userId: 'usr_vicario', roles: ['teacher'] },
        'staff_requests.decide_teachers',
        '2026-10-01',
        DEFAULT_DELEGATION_POLICY,
      ),
    ).toBeNull();
  });
});

describe('the ground of a decision', () => {
  const teachers = { deciderRole: 'principal', applicantGroup: staffApplicantGroup(['teacher']) };
  it('lets the principal decide on his own power, the vicario only on delegation', () => {
    expect(staffDecisionGround(teachers, { roles: ['principal'], delegated: false })).toBe('own');
    expect(
      staffDecisionGround(teachers, { roles: ['vice_principal'], delegated: false }),
    ).toBeNull();
    expect(staffDecisionGround(teachers, { roles: ['vice_principal'], delegated: true })).toBe(
      'delegation',
    );
  });

  it('keeps the standing choice of the school (CONF-1) and leaves the ATA out of a delegation', () => {
    expect(
      staffDecisionGround(
        { deciderRole: 'vice_principal', applicantGroup: 'teachers' },
        { roles: ['vice_principal'], delegated: false },
      ),
    ).toBe('standing');
    expect(
      staffDecisionGround(
        { deciderRole: 'principal', applicantGroup: staffApplicantGroup(['school_assistant']) },
        { roles: ['vice_principal'], delegated: true },
      ),
    ).toBeNull();
    expect(
      staffDecisionGround(
        { deciderRole: 'principal', applicantGroup: staffApplicantGroup(['dsga']) },
        { roles: ['vice_principal'], delegated: true },
      ),
    ).toBeNull();
    expect(
      staffDecisionGround(
        { deciderRole: 'dsga', applicantGroup: 'ata' },
        { roles: ['vice_principal'], delegated: true },
      ),
    ).toBeNull();
  });
});
