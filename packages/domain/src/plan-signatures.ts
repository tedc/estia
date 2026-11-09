import {
  type ActChannel,
  type ActProgress,
  actChannelOf,
  actProgress,
  checkPaperRecord,
  inRegister,
  type PaperRecordCheck,
} from './paper-or-register';
import {
  DEFAULT_PLAN_SIGNATURE_POLICY,
  type PlanSignaturePolicy,
  sharedWithStudent,
} from './student-plans';
import type { PlanSignatureRole, StudentPlanKind } from './vocabulary';

/**
 * PEI, PDP and PFI signed in the register or on paper (HYB-6): the family takes an approved
 * version with its own account, or signs the printed version at the GLO table or at the front
 * desk, and who keeps special-category data records the signed sheet. Each school decides, for
 * each kind of plan, which forms it uses (`ActChannel` of HYB-1), and when a version counts as
 * «firmato»: one signer is enough (`any`) or every one is needed (`all`). The defaults keep what
 * the register did before: both forms, one signature. Who signs a student of age's plans is the
 * other choice of the school (`PlanSignaturePolicy`, PLAN-5).
 */
export const PLAN_SIGNATURE_QUORUMS = ['any', 'all'] as const;
export type PlanSignatureQuorum = (typeof PLAN_SIGNATURE_QUORUMS)[number];

export interface PlanSignatureChannelPolicy {
  pei: ActChannel;
  pdp: ActChannel;
  pfi: ActChannel;
  pfp: ActChannel;
  /** When a version counts as signed: one signer (`any`) or every signer (`all`). */
  quorum: PlanSignatureQuorum;
}

export const DEFAULT_PLAN_SIGNATURE_CHANNELS: Readonly<PlanSignatureChannelPolicy> = {
  pei: 'both',
  pdp: 'both',
  pfi: 'both',
  pfp: 'both',
  quorum: 'any',
};

/** A stored quorum the register no longer knows reads as `any`, the starting value. */
export function planSignatureQuorumOf(stored: string): PlanSignatureQuorum {
  return (PLAN_SIGNATURE_QUORUMS as readonly string[]).includes(stored)
    ? (stored as PlanSignatureQuorum)
    : 'any';
}

/** The school's choice as stored (text columns): unknown values read as the defaults. */
export function planSignatureChannelsOf(stored: {
  pei: string;
  pdp: string;
  pfi: string;
  pfp: string;
  quorum: string;
}): PlanSignatureChannelPolicy {
  return {
    pei: actChannelOf(stored.pei),
    pdp: actChannelOf(stored.pdp),
    pfi: actChannelOf(stored.pfi),
    pfp: actChannelOf(stored.pfp),
    quorum: planSignatureQuorumOf(stored.quorum),
  };
}

/**
 * One who signs: `key` is the guardian's user id, or `student` for the student (who may have no
 * account: a paper record names the role, not a user).
 */
export interface PlanSigner {
  key: string;
  role: PlanSignatureRole;
  /** Still expected to sign (a current guardian); false for one who signed and no longer is. */
  expected: boolean;
}

export const STUDENT_SIGNER_KEY = 'student';

/**
 * Who is expected to sign a kind of plan, as `planSignerRole` (PLAN-5) says: the guardians of a
 * minor; the student for their own PFI or PFP and, once of age, for every plan of theirs; the
 * guardians of a student of age only when the school lets them sign too.
 */
export function expectedPlanSigners(
  kind: StudentPlanKind,
  guardianUserIds: readonly string[],
  studentIsAdult = false,
  policy: PlanSignaturePolicy = DEFAULT_PLAN_SIGNATURE_POLICY,
): PlanSigner[] {
  const guardiansSign = !studentIsAdult || policy.adultSigners === 'student_and_guardians';
  const guardians = guardiansSign
    ? [...new Set(guardianUserIds)].map((key) => ({
        key,
        role: 'guardian' as const,
        expected: true,
      }))
    : [];
  return sharedWithStudent(kind) || studentIsAdult
    ? [...guardians, { key: STUDENT_SIGNER_KEY, role: 'self', expected: true }]
    : guardians;
}

/** A standing signature: in the register (when it was given) or on paper (the date of the sheet). */
export interface PlanSignatureMark {
  key: string;
  at: string;
}

export interface PlanSignerProgress extends ActProgress {
  key: string;
  role: PlanSignatureRole;
  expected: boolean;
}

export interface PlanSignatureStatus {
  signers: PlanSignerProgress[];
  /** Whether the version counts as signed under the school's quorum. */
  signed: boolean;
  /** Signers expected, and how many of them have signed (register or paper). */
  expectedCount: number;
  signedCount: number;
}

/**
 * Where the signatures of an approved version stand, signer by signer, under the school's choice
 * for its kind: signed in the register, on paper, or not yet. What was done is never hidden: one
 * who signed and is no longer a guardian is listed, not expected. With no signer expected (no
 * guardian on record) the version is not «firmato» until someone signs.
 */
export function planSignatureStatus(
  signers: readonly PlanSigner[],
  marks: { register: readonly PlanSignatureMark[]; paper: readonly PlanSignatureMark[] },
  channel: ActChannel,
  quorum: PlanSignatureQuorum,
): PlanSignatureStatus {
  const all = [...signers];
  for (const mark of [...marks.register, ...marks.paper])
    if (!all.some((s) => s.key === mark.key))
      all.push({
        key: mark.key,
        role: mark.key === STUDENT_SIGNER_KEY ? 'self' : 'guardian',
        expected: false,
      });
  const rows = all.map((s) => ({
    key: s.key,
    role: s.role,
    expected: s.expected,
    ...actProgress(
      {
        registerAt: marks.register.find((m) => m.key === s.key)?.at ?? null,
        paperAt: marks.paper.find((m) => m.key === s.key)?.at ?? null,
      },
      channel,
    ),
  }));
  const expected = rows.filter((r) => r.expected);
  const signedCount = expected.filter((r) => r.where !== null).length;
  const anySigned = rows.some((r) => r.where !== null);
  const signed =
    quorum === 'all'
      ? expected.length > 0 && signedCount === expected.length
      : expected.length > 0
        ? signedCount > 0
        : anySigned;
  return { signers: rows, signed, expectedCount: expected.length, signedCount };
}

export type PlanRegisterSignatureRefusal =
  | 'register_not_used'
  | 'plan_not_approved'
  | 'plan_already_signed';

/**
 * Whether the family (or the student) may sign a version with their own account: the school
 * takes the register for this kind, the version is approved, and they have not signed it yet,
 * in the register or on paper (a mistaken signature is cancelled first).
 */
export function checkPlanRegisterSignature(
  channel: ActChannel,
  state: { approved: boolean; signed: boolean },
): { ok: true } | { ok: false; reason: PlanRegisterSignatureRefusal } {
  if (!inRegister(channel)) return { ok: false, reason: 'register_not_used' };
  if (!state.approved) return { ok: false, reason: 'plan_not_approved' };
  if (state.signed) return { ok: false, reason: 'plan_already_signed' };
  return { ok: true };
}

export type PlanPaperSignatureRefusal =
  | 'plan_not_approved'
  | 'not_a_signer'
  | 'signed_in_register'
  | 'signed_in_future'
  | 'signed_before_approval';

/**
 * Whether the office may record «firmato su carta» for one signer of a version: the school takes
 * paper for this kind; the version is approved; the signer is expected to sign it; they have not
 * signed it in the register; the date of the sheet is neither in the future nor before the
 * approval; and there is no standing paper record for them (a wrong one is cancelled first).
 */
export function checkPlanPaperSignature(
  channel: ActChannel,
  state: {
    approvedOn: string | null;
    isSigner: boolean;
    signedInRegister: boolean;
    marked: boolean;
    signedOn: string;
    today: string;
  },
): PaperRecordCheck<PlanPaperSignatureRefusal> {
  const refusal: PlanPaperSignatureRefusal | null =
    state.approvedOn === null
      ? 'plan_not_approved'
      : !state.isSigner
        ? 'not_a_signer'
        : state.signedInRegister
          ? 'signed_in_register'
          : state.signedOn > state.today
            ? 'signed_in_future'
            : state.signedOn < state.approvedOn
              ? 'signed_before_approval'
              : null;
  return checkPaperRecord(channel, { marked: state.marked, refusal });
}
