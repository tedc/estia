import type { SignatureRole, TeachingKind } from './vocabulary';

/**
 * Rules of the lesson register: in which role a teacher signs an hour, who may cover an absent
 * colleague (supplenza), and when homework can be due.
 */

/** A valid teaching post of the signer in the lesson's class. */
export interface SignerPost {
  kind: TeachingKind;
  subjectId: string;
}

/**
 * The role of a signature from the signer's posts in the class: the post of the lesson's subject
 * first (the curricular teacher, or the ITP of that subject), otherwise any post in the class
 * (a support teacher, an ITP in co-teaching). `null` when the signer has no post there: they can
 * sign only as an authorised substitute.
 */
export function signatureRoleFor(
  posts: readonly SignerPost[],
  lessonSubjectId: string,
): SignatureRole | null {
  const post = posts.find((p) => p.subjectId === lessonSubjectId) ?? posts[0];
  return post ? post.kind : null;
}

export type SubstitutionCheck =
  | { ok: true }
  | { ok: false; reason: 'substitute_is_absent_teacher' | 'substitute_busy' };

/**
 * A substitute covers one hour of an absent teacher: not the absent teacher themself, and not
 * someone already busy in that hour (their own timetable, or another substitution).
 */
export function checkSubstitution(input: {
  absentTeacherId: string;
  substituteId: string;
  substituteBusy: boolean;
}): SubstitutionCheck {
  if (input.absentTeacherId === input.substituteId)
    return { ok: false, reason: 'substitute_is_absent_teacher' };
  if (input.substituteBusy) return { ok: false, reason: 'substitute_busy' };
  return { ok: true };
}

export type HomeworkDueCheck = { ok: true } | { ok: false; reason: 'due_before_assigned' };

/** Homework is due on or after the day it is assigned (both YYYY-MM-DD). */
export function checkHomeworkDue(assignedOn: string, dueOn: string): HomeworkDueCheck {
  return dueOn >= assignedOn ? { ok: true } : { ok: false, reason: 'due_before_assigned' };
}

/**
 * The subject of a lesson a substitute records: the absent teacher's, or one the substitute
 * teaches (a substitute who does their own subject, e.g. a maths teacher covering an hour of
 * art doing maths). The lesson then counts for that subject.
 */
export function substituteMayRecord(
  substitutionSubjectId: string,
  ownSubjectIds: readonly string[],
  lessonSubjectId: string,
): boolean {
  return lessonSubjectId === substitutionSubjectId || ownSubjectIds.includes(lessonSubjectId);
}
