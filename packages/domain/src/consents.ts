/**
 * Forms and consents (moduli e consensi): a text in a version, addressed to some students, that
 * a guardian of a minor or the student of age accepts or refuses by a deadline. One standing
 * answer per student; a consent can be withdrawn (GDPR, art. 7, c. 3) and answered again.
 */

export interface ConsentAnswerDraft {
  /** Today, in the school's time zone. */
  on: string;
  deadline: string | null;
  formWithdrawn: boolean;
  alreadyAnswered: boolean;
  respondent: 'guardian' | 'self' | null;
}

export type ConsentAnswerCheck =
  | { ok: true }
  | {
      ok: false;
      reason: 'form_withdrawn' | 'deadline_passed' | 'already_answered' | 'not_a_respondent';
    };

export function checkConsentAnswer(draft: ConsentAnswerDraft): ConsentAnswerCheck {
  if (draft.respondent === null) return { ok: false, reason: 'not_a_respondent' };
  if (draft.formWithdrawn) return { ok: false, reason: 'form_withdrawn' };
  if (draft.deadline !== null && draft.on > draft.deadline)
    return { ok: false, reason: 'deadline_passed' };
  if (draft.alreadyAnswered) return { ok: false, reason: 'already_answered' };
  return { ok: true };
}

/** Who answers for a student: the student of age themselves, otherwise a guardian. */
export function consentRespondent(input: {
  studentIsAdult: boolean;
  isSelf: boolean;
  isEligibleGuardian: boolean;
}): 'guardian' | 'self' | null {
  if (input.studentIsAdult) return input.isSelf ? 'self' : null;
  return input.isEligibleGuardian ? 'guardian' : null;
}

export interface ConsentTally {
  total: number;
  accepted: number;
  refused: number;
  pending: number;
}

/** Answers counted by class (or any group key); pending = no standing answer. */
export function tallyConsents(
  requests: readonly { group: string; answer: 'accepted' | 'refused' | null }[],
): Map<string, ConsentTally> {
  const result = new Map<string, ConsentTally>();
  for (const r of requests) {
    const t = result.get(r.group) ?? { total: 0, accepted: 0, refused: 0, pending: 0 };
    t.total++;
    if (r.answer === 'accepted') t.accepted++;
    else if (r.answer === 'refused') t.refused++;
    else t.pending++;
    result.set(r.group, t);
  }
  return result;
}

/**
 * The answer of a form that needs every guardian (both parents, c.c. art. 316): refused as soon as
 * one refuses, accepted once all who may act have accepted, otherwise still pending.
 * `guardians` = how many guardians may answer that day.
 */
export function jointConsentAnswer(
  answers: readonly ('accepted' | 'refused')[],
  guardians: number,
): 'accepted' | 'refused' | 'pending' {
  if (answers.includes('refused')) return 'refused';
  if (guardians > 0 && answers.filter((a) => a === 'accepted').length >= guardians)
    return 'accepted';
  return 'pending';
}
