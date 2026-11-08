import type { AdultGuardianAccess } from './vocabulary';

/**
 * Families and guardianship (tutela): who among a student's guardians may see and do what. A
 * guardian whose access a court has excluded sees nothing and does not appear; at 18 the student
 * justifies by themselves and the school decides what the guardians still see. The change
 * happens by itself, from the birth date.
 */

export const AGE_OF_MAJORITY = 18;

/**
 * The day a person born on `birthDate` comes of age (c.c., art. 2). Born on 29 February: in a year
 * without that day, 1 March (to be verified, docs/decisions.md).
 */
export function adulthoodDate(birthDate: string, age: number = AGE_OF_MAJORITY): string {
  const [y, m, d] = birthDate.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y + age, m - 1, d));
  // Date.UTC rolls 29 February over to 1 March in a common year: that is the rule we want.
  return target.toISOString().slice(0, 10);
}

export function isAdult(birthDate: string, on: string): boolean {
  return on >= adulthoodDate(birthDate);
}

export interface GuardianPolicy {
  adultAccess: AdultGuardianAccess;
  /** Whether the guardians of a student of age may still justify absences. */
  adultGuardiansCanJustify: boolean;
  /**
   * Whether the student of age may choose, area by area, what their guardians still see: their
   * choice then replaces `adultAccess` for them (GDPR art. 8 and the age for school data: to be
   * verified, docs/decisions.md).
   */
  adultStudentsChoose: boolean;
}

export const DEFAULT_GUARDIAN_POLICY: GuardianPolicy = {
  adultAccess: 'full',
  adultGuardiansCanJustify: false,
  adultStudentsChoose: true,
};

/**
 * The choice of a student of age about their guardians: `record` (grades, attendance, notes,
 * documents and meetings), `communications` (the school's notices). The latest one stands.
 */
export interface AdultStudentConsent {
  record: boolean;
  communications: boolean;
}

export interface GuardianFacts {
  /** Excluded by a court decision: sees nothing, does nothing, is not shown. */
  accessDenied: boolean;
  canJustify: boolean;
  receivesCommunications: boolean;
  studentIsAdult: boolean;
  /** The student's own choice, once of age; none = the school's rule. */
  studentConsent?: AdultStudentConsent | null;
}

/**
 * What a guardian may do: `record` (grades, attendance, notes, documents), `meetings`,
 * `communications`, `justify`, `delegate` (who picks up a minor at the door).
 */
export type GuardianArea = 'record' | 'meetings' | 'communications' | 'justify' | 'delegate';

export function guardianMay(
  area: GuardianArea,
  facts: GuardianFacts,
  policy: GuardianPolicy = DEFAULT_GUARDIAN_POLICY,
): boolean {
  if (facts.accessDenied) return false;
  const adult = facts.studentIsAdult;
  // The student's choice counts only once of age and only if the school lets students choose.
  const consent = adult && policy.adultStudentsChoose ? (facts.studentConsent ?? null) : null;
  const sees = consent ? consent.record : policy.adultAccess === 'full';
  switch (area) {
    case 'record':
    case 'meetings':
      return !adult || sees;
    case 'communications':
      return (
        facts.receivesCommunications &&
        (!adult || (consent ? consent.communications : policy.adultAccess !== 'none'))
      );
    case 'justify':
      // Justifying means seeing the absences: a student who took the record away takes it too.
      return (
        facts.canJustify && (!adult || (policy.adultGuardiansCanJustify && (!consent || sees)))
      );
    case 'delegate':
      return !adult;
  }
}

export interface DelegationDraft {
  validFrom: string;
  validTo: string | null;
  studentBirthDate: string;
}

export type DelegationCheck =
  | { ok: true }
  | { ok: false; reason: 'dates_out_of_order' | 'student_of_age' };

/** A pickup delegation ends before the student comes of age (then nobody picks them up). */
export function checkPickupDelegation(draft: DelegationDraft): DelegationCheck {
  if (draft.validTo !== null && draft.validTo < draft.validFrom)
    return { ok: false, reason: 'dates_out_of_order' };
  if (isAdult(draft.studentBirthDate, draft.validFrom))
    return { ok: false, reason: 'student_of_age' };
  return { ok: true };
}
