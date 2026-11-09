import {
  type ActChannel,
  type ActProgress,
  actProgress,
  checkPaperRecord,
  inRegister,
  type PaperRecordCheck,
} from './paper-or-register';

/**
 * Forms and field trips between paper and register (HYB-2), on the shared pieces of HYB-1.
 *
 * A form (also the authorisation of a trip) is answered in the register by a guardian or by the
 * student of age, or on the printed slip (tagliando) that the office then records: which guardian
 * signed, with the date written on the sheet. The school decides which forms it uses for the
 * answers; the paper answer counts as the one in the register.
 *
 * Each accompanying teacher takes on the duty of supervision (C.M. 291/1992) with a tap in the
 * register or by signing the sheet, recorded by the office the same way; the school decides
 * where, and whether a trip waits for the commitments before it is approved.
 */

/** Where the forms are answered: both, as the register worked before HYB-2. */
export const DEFAULT_CONSENT_ANSWER_CHANNEL: ActChannel = 'both';

export interface CompanionCommitmentPolicy {
  /** Where the accompanying teachers take on the duty of supervision. */
  channel: ActChannel;
  /** The presidenza approves only once the companions needed have committed. */
  beforeApproval: boolean;
}

export const DEFAULT_COMPANION_COMMITMENT_POLICY: Readonly<CompanionCommitmentPolicy> = {
  channel: 'both',
  beforeApproval: true,
};

/** Whether the register lets the family answer the form itself (else only the paper slip). */
export const answersInRegister = (channel: ActChannel): boolean => inRegister(channel);

/**
 * Guardians' signatures a paper slip needs: one, unless the form needs every guardian (c.c., art.
 * 316) and the answer is an acceptance: then each guardian who may act, at most the two lines of
 * the slip. A refusal stands with one signature, as in the register (`jointConsentAnswer`).
 */
export function requiredGuardianSignatures(input: {
  allGuardians: boolean;
  answer: 'accepted' | 'refused';
  /** Guardians who may act for the student on the day. */
  eligibleGuardians: number;
}): number {
  if (!input.allGuardians || input.answer === 'refused') return 1;
  return Math.min(2, Math.max(1, input.eligibleGuardians));
}

export interface PaperConsentDraft {
  /** Today, in the school's time zone. */
  on: string;
  /** The date written on the sheet. */
  signedOn: string;
  /** The day the form was published. */
  publishedOn: string;
  deadline: string | null;
  formWithdrawn: boolean;
  /** A standing answer already (in the register or on paper). */
  alreadyAnswered: boolean;
  allGuardians: boolean;
  answer: 'accepted' | 'refused';
  studentIsAdult: boolean;
  /** Who signed the slip according to the office. */
  signer: 'guardian' | 'self';
  /** The guardians who signed (for `signer: 'guardian'`). */
  guardianIds: readonly string[];
  /** The guardians who may act for the student on the day the sheet was signed. */
  eligibleGuardianIds: readonly string[];
}

export type PaperConsentRefusal =
  | 'form_withdrawn'
  | 'signed_in_future'
  | 'signed_before_form'
  | 'signed_after_deadline'
  | 'signer_not_respondent'
  | 'same_guardian_twice'
  | 'second_signature_required';

/**
 * Whether the office may record a signed slip: the school takes paper for the answers, there is
 * no standing answer yet (`already_marked`), the form stands, the sheet was signed between the
 * publication and the deadline (recorded later is fine), and who signed is who answers: the
 * student of age themselves, otherwise guardians who may act, two when the form needs both.
 */
export function checkPaperConsent(
  channel: ActChannel,
  draft: PaperConsentDraft,
): PaperRecordCheck<PaperConsentRefusal> {
  return checkPaperRecord<PaperConsentRefusal>(channel, {
    marked: draft.alreadyAnswered,
    refusal: paperConsentRefusal(draft),
  });
}

function paperConsentRefusal(draft: PaperConsentDraft): PaperConsentRefusal | null {
  if (draft.formWithdrawn) return 'form_withdrawn';
  if (draft.signedOn > draft.on) return 'signed_in_future';
  if (draft.signedOn < draft.publishedOn) return 'signed_before_form';
  if (draft.deadline !== null && draft.signedOn > draft.deadline) return 'signed_after_deadline';
  if (draft.studentIsAdult)
    return draft.signer === 'self' && draft.guardianIds.length === 0
      ? null
      : 'signer_not_respondent';
  if (draft.signer !== 'guardian' || draft.guardianIds.length === 0) return 'signer_not_respondent';
  if (new Set(draft.guardianIds).size !== draft.guardianIds.length) return 'same_guardian_twice';
  if (draft.guardianIds.some((g) => !draft.eligibleGuardianIds.includes(g)))
    return 'signer_not_respondent';
  const needed = requiredGuardianSignatures({
    allGuardians: draft.allGuardians,
    answer: draft.answer,
    eligibleGuardians: draft.eligibleGuardianIds.length,
  });
  if (draft.guardianIds.length < needed) return 'second_signature_required';
  return null;
}

/** What the register knows of one companion's commitment. */
export interface CommitmentTrace {
  /** The teacher committed with a tap in the register (standing). */
  registerAt: string | null;
  /** The office recorded the signed sheet (standing). */
  paperAt: string | null;
}

/** Where a companion's commitment stands under the school's choice (HYB-1 `actProgress`). */
export function commitmentProgress(trace: CommitmentTrace, channel: ActChannel): ActProgress {
  return actProgress(trace, channel);
}

/** How many companions have committed, as the school counts them. */
export function committedCompanions(progress: readonly ActProgress[]): number {
  return progress.filter((p) => p.where !== null).length;
}

export type CommitmentRefusal =
  | 'register_not_used'
  | 'trip_cancelled'
  | 'trip_approved'
  | 'already_committed';

/**
 * Whether the companion may commit in the register: the school takes the register for it, the
 * trip stands and is not yet approved, and there is no standing commitment (register or paper).
 */
export function checkRegisterCommitment(
  channel: ActChannel,
  state: { committed: boolean; tripCancelled: boolean; tripApproved: boolean },
): { ok: true } | { ok: false; reason: CommitmentRefusal } {
  if (!inRegister(channel)) return { ok: false, reason: 'register_not_used' };
  if (state.tripCancelled) return { ok: false, reason: 'trip_cancelled' };
  if (state.tripApproved) return { ok: false, reason: 'trip_approved' };
  if (state.committed) return { ok: false, reason: 'already_committed' };
  return { ok: true };
}

/** Whether the office may record the companion's signed sheet (HYB-1 `checkPaperRecord`). */
export function checkPaperCommitment(
  channel: ActChannel,
  state: {
    committed: boolean;
    tripCancelled: boolean;
    tripApproved: boolean;
    signedOn: string;
    on: string;
  },
): PaperRecordCheck<'trip_cancelled' | 'trip_approved' | 'signed_in_future'> {
  return checkPaperRecord(channel, {
    marked: state.committed,
    refusal: state.tripCancelled
      ? 'trip_cancelled'
      : state.tripApproved
        ? 'trip_approved'
        : state.signedOn > state.on
          ? 'signed_in_future'
          : null,
  });
}
