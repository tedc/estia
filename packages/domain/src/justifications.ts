import { type ActChannel, inRegister, onPaper } from './paper-or-register';

/**
 * Justifications between the booklet and the register (HYB-4). Each school decides where an
 * absence is justified (an `ActChannel`): in the register, by the guardian or the student of age
 * with their own account; on paper, on the booklet (libretto) or on a printed form signed at home
 * and brought to school, where a teacher or the office records it; or both (the starting value).
 */

/** Where a justification was given. Values are added, never renamed. */
export const JUSTIFICATION_CHANNELS = ['register', 'paper'] as const;
export type JustificationChannel = (typeof JUSTIFICATION_CHANNELS)[number];

/** The paper a justification was written on: the school booklet or the printed form. */
export const PAPER_JUSTIFICATION_DOCUMENTS = ['booklet', 'form'] as const;
export type PaperJustificationDocument = (typeof PAPER_JUSTIFICATION_DOCUMENTS)[number];

/** Who signed a paper justification: a guardian of the student, or the student of age. */
export const PAPER_JUSTIFICATION_SIGNERS = ['guardian', 'student'] as const;
export type PaperJustificationSigner = (typeof PAPER_JUSTIFICATION_SIGNERS)[number];

/** Starting value of the school's choice: both forms count. */
export const DEFAULT_JUSTIFICATION_CHANNEL: ActChannel = 'both';

/** What the school's choice means for the register: who sees what. */
export interface JustificationForms {
  /** The family (guardian, student of age) justifies from the register: the «Giustifica» button. */
  familyInRegister: boolean;
  /** Teachers and office record a paper justification (booklet, form). */
  staffFromPaper: boolean;
}

export function justificationForms(channel: ActChannel): JustificationForms {
  return { familyInRegister: inRegister(channel), staffFromPaper: onPaper(channel) };
}

export type JustificationRefusal =
  | 'paper_justification_disabled'
  | 'register_justification_disabled'
  | 'signer_not_guardian'
  | 'signer_not_adult'
  | 'signed_on_in_future';

export type JustificationCheck = { ok: true } | { ok: false; reason: JustificationRefusal };

/** Who justifies and how, as the API knows it before writing. */
export type JustificationAttempt =
  /** A guardian or the student of age, with their own account. */
  | { by: 'family' }
  /** A teacher of the class or the office, from the booklet or a form signed at home. */
  | {
      by: 'staff';
      /** Left out by clients written before HYB-4: the signer is not known. */
      signer?: {
        kind: PaperJustificationSigner;
        /** For a guardian: whether they may justify this student today (court, consent of age). */
        guardianMayJustify?: boolean;
        /** For the student: whether they were of age on the day of the absence. */
        studentAdult?: boolean;
      };
      /** The date written on the paper (YYYY-MM-DD), if given. */
      signedOn?: string;
    };

/**
 * Whether a justification may be written under the school's choice. A family in the register
 * needs the register; a teacher recording paper needs paper (`paper_justification_disabled`, a
 * stable code). Paper names who signed: a guardian allowed to justify, or the student only when of
 * age on the day of the absence; the date on the paper cannot be after today.
 */
export function checkJustification(
  channel: ActChannel,
  attempt: JustificationAttempt,
  today: string,
): JustificationCheck {
  const forms = justificationForms(channel);
  if (attempt.by === 'family')
    return forms.familyInRegister
      ? { ok: true }
      : { ok: false, reason: 'register_justification_disabled' };
  if (!forms.staffFromPaper) return { ok: false, reason: 'paper_justification_disabled' };
  const { signer, signedOn } = attempt;
  if (signer?.kind === 'guardian' && !signer.guardianMayJustify)
    return { ok: false, reason: 'signer_not_guardian' };
  if (signer?.kind === 'student' && !signer.studentAdult)
    return { ok: false, reason: 'signer_not_adult' };
  if (signedOn && signedOn > today) return { ok: false, reason: 'signed_on_in_future' };
  return { ok: true };
}

/** A stored channel the register no longer knows reads as paper: it was recorded by the staff. */
export function justificationChannelOf(stored: string): JustificationChannel {
  return (JUSTIFICATION_CHANNELS as readonly string[]).includes(stored)
    ? (stored as JustificationChannel)
    : 'paper';
}
