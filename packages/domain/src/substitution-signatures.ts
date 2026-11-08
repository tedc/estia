/**
 * Supplenze between paper and register (SUB-7): where the substitute takes notice of a
 * substitution (presa visione) and where the hour is signed. Every school decides, for each of
 * the two: only in the register, only on the paper sheet at the front desk, or both (either one
 * counts). `DEFAULT_SUBSTITUTION_SIGNATURE_POLICY` keeps both, as the register worked before.
 */
export const SIGNATURE_CHANNELS = ['register', 'paper', 'both'] as const;
export type SignatureChannel = (typeof SIGNATURE_CHANNELS)[number];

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

/** Whether the register takes this step. */
export const inRegister = (channel: SignatureChannel): boolean => channel !== 'paper';
/** Whether the paper sheet takes this step. */
export const onPaper = (channel: SignatureChannel): boolean => channel !== 'register';

/** Whether the printed sheet keeps the column for the signature (else a list for the desk). */
export function sheetHasSignatures(policy: SubstitutionSignaturePolicy): boolean {
  return onPaper(policy.acknowledgement) || onPaper(policy.lessonSignature);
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

export type SignatureWhere = 'register' | 'paper';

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
  const paper = trace.paperSignedAt !== null;
  const seen: SignatureWhere | null = trace.seenAt
    ? 'register'
    : paper && onPaper(policy.acknowledgement)
      ? 'paper'
      : null;
  const signed: SignatureWhere | null = trace.lessonSignedAt
    ? 'register'
    : paper && onPaper(policy.lessonSignature)
      ? 'paper'
      : null;
  return {
    seen,
    signed,
    askAcknowledgement: inRegister(policy.acknowledgement) && seen === null,
    askLessonSignature: inRegister(policy.lessonSignature) && signed === null,
    signOnSheet:
      !paper &&
      ((onPaper(policy.acknowledgement) && seen === null) ||
        (onPaper(policy.lessonSignature) && signed === null)),
  };
}

export type PaperSignatureCheck =
  | { ok: true }
  | { ok: false; reason: 'paper_not_used' | 'substitution_cancelled' | 'already_marked' };

/** Whether the office may mark a substitution «firmato sul foglio». */
export function checkPaperSignature(
  policy: SubstitutionSignaturePolicy,
  state: { cancelled: boolean; marked: boolean },
): PaperSignatureCheck {
  if (!sheetHasSignatures(policy)) return { ok: false, reason: 'paper_not_used' };
  if (state.cancelled) return { ok: false, reason: 'substitution_cancelled' };
  if (state.marked) return { ok: false, reason: 'already_marked' };
  return { ok: true };
}

/** A stored value the register no longer knows reads as the starting value, never breaks. */
export function signatureChannelOf(stored: string): SignatureChannel {
  return (SIGNATURE_CHANNELS as readonly string[]).includes(stored)
    ? (stored as SignatureChannel)
    : 'both';
}
