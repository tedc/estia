import { describe, expect, it } from 'vitest';
import {
  checkPlanPaperSignature,
  checkPlanRegisterSignature,
  DEFAULT_PLAN_SIGNATURE_CHANNELS,
  expectedPlanSigners,
  planSignatureChannelsOf,
  planSignatureStatus,
  STUDENT_SIGNER_KEY,
} from './plan-signatures';

const paperState = {
  approvedOn: '2026-10-20' as string | null,
  isSigner: true,
  signedInRegister: false,
  marked: false,
  signedOn: '2026-10-22',
  today: '2026-10-25',
};

describe('plan signatures between paper and register (HYB-6)', () => {
  it('starts with both forms and one signature, unknown values read as the defaults', () => {
    expect(DEFAULT_PLAN_SIGNATURE_CHANNELS).toEqual({
      pei: 'both',
      pdp: 'both',
      pfi: 'both',
      pfp: 'both',
      quorum: 'any',
    });
    expect(
      planSignatureChannelsOf({
        pei: 'paper',
        pdp: 'fax',
        pfi: 'register',
        pfp: 'paper',
        quorum: '?',
      }),
    ).toEqual({ pei: 'paper', pdp: 'both', pfi: 'register', pfp: 'paper', quorum: 'any' });
  });

  it('expects the guardians, and the student for their PFI', () => {
    expect(expectedPlanSigners('pei', ['usr_a', 'usr_a', 'usr_b']).map((s) => s.key)).toEqual([
      'usr_a',
      'usr_b',
    ]);
    expect(expectedPlanSigners('pfi', ['usr_a']).map((s) => s.role)).toEqual(['guardian', 'self']);
  });

  it('follows the school on a student of age (PLAN-5): the student signs every plan', () => {
    expect(expectedPlanSigners('pei', ['usr_a'], true).map((s) => s.role)).toEqual([
      'guardian',
      'self',
    ]);
    expect(
      expectedPlanSigners('pdp', ['usr_a'], true, { adultSigners: 'student' }).map((s) => s.role),
    ).toEqual(['self']);
  });

  it('says for each signer: in the register, on paper, not yet', () => {
    const signers = expectedPlanSigners('pfi', ['usr_a', 'usr_b']);
    const status = planSignatureStatus(
      signers,
      {
        register: [{ key: 'usr_a', at: '2026-10-21T08:00:00.000Z' }],
        paper: [{ key: STUDENT_SIGNER_KEY, at: '2026-10-22' }],
      },
      'both',
      'any',
    );
    expect(status.signers.map((s) => [s.key, s.where, s.at])).toEqual([
      ['usr_a', 'register', '2026-10-21T08:00:00.000Z'],
      ['usr_b', null, null],
      ['student', 'paper', '2026-10-22'],
    ]);
    expect(status.signers[1]).toMatchObject({ askInRegister: true, signOnPaper: true });
    expect(status).toMatchObject({ signed: true, expectedCount: 3, signedCount: 2 });
  });

  it('counts the version signed under the school quorum', () => {
    const signers = expectedPlanSigners('pei', ['usr_a', 'usr_b']);
    const marks = { register: [{ key: 'usr_a', at: '2026-10-21T08:00:00.000Z' }], paper: [] };
    expect(planSignatureStatus(signers, marks, 'both', 'any').signed).toBe(true);
    expect(planSignatureStatus(signers, marks, 'both', 'all').signed).toBe(false);
    expect(planSignatureStatus([], { register: [], paper: [] }, 'both', 'any').signed).toBe(false);
  });

  it('keeps what was done: a former guardian stays listed, not expected', () => {
    const status = planSignatureStatus(
      expectedPlanSigners('pdp', ['usr_b']),
      { register: [{ key: 'usr_old', at: '2026-10-21T08:00:00.000Z' }], paper: [] },
      'paper',
      'all',
    );
    expect(status.signers.map((s) => [s.key, s.expected, s.where])).toEqual([
      ['usr_b', true, null],
      ['usr_old', false, 'register'],
    ]);
    expect(status.signed).toBe(false);
    // Only paper: the register no longer asks.
    expect(status.signers[0]).toMatchObject({ askInRegister: false, signOnPaper: true });
  });

  it('counts a paper record only where the school takes paper', () => {
    const status = planSignatureStatus(
      expectedPlanSigners('pdp', ['usr_a']),
      { register: [], paper: [{ key: 'usr_a', at: '2026-10-22' }] },
      'register',
      'any',
    );
    expect(status.signers[0]?.where).toBeNull();
    expect(status.signed).toBe(false);
  });

  it('lets the family sign in the register where the school takes it, once', () => {
    expect(checkPlanRegisterSignature('paper', { approved: true, signed: false })).toEqual({
      ok: false,
      reason: 'register_not_used',
    });
    expect(checkPlanRegisterSignature('both', { approved: false, signed: false })).toEqual({
      ok: false,
      reason: 'plan_not_approved',
    });
    expect(checkPlanRegisterSignature('register', { approved: true, signed: true })).toEqual({
      ok: false,
      reason: 'plan_already_signed',
    });
    expect(checkPlanRegisterSignature('both', { approved: true, signed: false })).toEqual({
      ok: true,
    });
  });

  it('records a paper signature where the school takes paper, with a sound date', () => {
    expect(checkPlanPaperSignature('both', paperState)).toEqual({ ok: true });
    const refused = (channel: 'register' | 'both', change: Partial<typeof paperState>) => {
      const check = checkPlanPaperSignature(channel, { ...paperState, ...change });
      return check.ok ? null : check.reason;
    };
    expect(refused('register', {})).toBe('paper_not_used');
    expect(refused('both', { approvedOn: null })).toBe('plan_not_approved');
    expect(refused('both', { isSigner: false })).toBe('not_a_signer');
    expect(refused('both', { signedInRegister: true })).toBe('signed_in_register');
    expect(refused('both', { signedOn: '2026-10-26' })).toBe('signed_in_future');
    expect(refused('both', { signedOn: '2026-10-19' })).toBe('signed_before_approval');
    expect(refused('both', { marked: true })).toBe('already_marked');
    // The same day as the approval: signed at the GLO table.
    expect(refused('both', { signedOn: '2026-10-20' })).toBeNull();
  });
});
