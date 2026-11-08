import {
  ACT_CHANNELS,
  type ActChannel,
  type ActWhere,
  actChannelOf,
  actProgress,
  checkPaperRecord,
  type PaperRecordCheck,
  paperInUse,
} from './paper-or-register';

/**
 * Supplenze between paper and register (SUB-7): where the substitute takes notice of a
 * substitution (presa visione) and where the hour is signed. Every school decides, for each of
 * the two: only in the register, only on the paper sheet at the front desk, or both (either one
 * counts). `DEFAULT_SUBSTITUTION_SIGNATURE_POLICY` keeps both, as the register worked before.
 * Built on the shared pieces of the hybrid flows (`paper-or-register.ts`, HYB-1).
 */
export const SIGNATURE_CHANNELS = ACT_CHANNELS;
export type SignatureChannel = ActChannel;

export interface SubstitutionSignaturePolicy {
  /** Where the substitute takes notice of the substitution. */
  acknowledgement: SignatureChannel;
  /** Where the hour is signed. */
  lessonSignature: SignatureChannel;
}

export const DEFAULT_SUBSTITUTION_SIGNATURE_POLICY: Readonly<SubstitutionSignaturePolicy> = {
  acknowledgement: 'both',
  lessonSignature: 'both',
};

/** Whether the printed sheet keeps the column for the signature (else a list for the desk). */
export function sheetHasSignatures(policy: SubstitutionSignaturePolicy): boolean {
  return paperInUse([policy.acknowledgement, policy.lessonSignature]);
}

/** What happened to a substitution, as the register knows it. */
export interface SubstitutionTrace {
  /** The substitute took notice in the register. */
  seenAt: string | null;
  /** The office marked «firmato sul foglio» (standing: not cancelled). */
  paperSignedAt: string | null;
  /** The substitute signed the hour in the class register (standing). */
  lessonSignedAt: string | null;
}

export type SignatureWhere = ActWhere;

export interface SubstitutionProgress {
  /** Where the substitute took notice; null = not yet (call them). */
  seen: SignatureWhere | null;
  /** Where the hour is signed; null = not yet. */
  signed: SignatureWhere | null;
  /** The register asks the substitute to take notice («Presa visione»). */
  askAcknowledgement: boolean;
  /** The register asks the substitute to sign the hour. */
  askLessonSignature: boolean;
  /** The printed sheet still wants the substitute's signature. */
  signOnSheet: boolean;
}

/**
 * Where a substitution stands under the school's choice. What was done is never hidden: a notice
 * taken in the register stays «nel registro» even if the school later uses only paper. The paper
 * mark counts as notice, and as the signature of the hour, only where the school takes paper.
 */
export function substitutionProgress(
  trace: SubstitutionTrace,
  policy: SubstitutionSignaturePolicy = DEFAULT_SUBSTITUTION_SIGNATURE_POLICY,
): SubstitutionProgress {
  // One paper mark covers both steps: notice and signature of the hour.
  const seen = actProgress(
    { registerAt: trace.seenAt, paperAt: trace.paperSignedAt },
    policy.acknowledgement,
  );
  const signed = actProgress(
    { registerAt: trace.lessonSignedAt, paperAt: trace.paperSignedAt },
    policy.lessonSignature,
  );
  return {
    seen: seen.where,
    signed: signed.where,
    askAcknowledgement: seen.askInRegister,
    askLessonSignature: signed.askInRegister,
    signOnSheet: seen.signOnPaper || signed.signOnPaper,
  };
}

export type PaperSignatureCheck = PaperRecordCheck<'substitution_cancelled'>;

/** Whether the office may mark a substitution «firmato sul foglio». */
export function checkPaperSignature(
  policy: SubstitutionSignaturePolicy,
  state: { cancelled: boolean; marked: boolean },
): PaperSignatureCheck {
  return checkPaperRecord([policy.acknowledgement, policy.lessonSignature], {
    marked: state.marked,
    refusal: state.cancelled ? 'substitution_cancelled' : null,
  });
}

/** A stored value the register no longer knows reads as the starting value, never breaks. */
export function signatureChannelOf(stored: string): SignatureChannel {
  return actChannelOf(stored, 'both');
}
