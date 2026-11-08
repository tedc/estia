import { DEFAULT_ALLOWED_TYPES } from './files';
import type { AssessmentPaperRelease } from './vocabulary';

/**
 * The paper of a planned assessment (PRV-1): the file of the composer (`tools/verifiche`, its
 * «Scarica» `.json`), its print in PDF or its Word copy, one or more (complete and simplified).
 * It must not reach students and families before the test: until the teacher releases it, only
 * the teacher of the assessment and the presidenza see it. What the school chooses is a
 * parameter: from when it may be released, and whether the other teachers of the class read it.
 */
export interface AssessmentPaperPolicy {
  release: AssessmentPaperRelease;
  /** The other teachers of the class (support, the colleague of the simplified copy) read it. */
  classTeachersRead: boolean;
}

/** Until the school chooses: released from the day after, kept from the other teachers. */
export const DEFAULT_ASSESSMENT_PAPER_POLICY: AssessmentPaperPolicy = {
  release: 'day_after',
  classTeachersRead: false,
};

/** Besides the usual documents, the composer's `.json` (read from the content, never the name). */
export const ASSESSMENT_PAPER_TYPES: readonly string[] = [
  ...DEFAULT_ALLOWED_TYPES,
  'application/json',
];

/**
 * Who is asking about a paper: its teacher, the presidenza, another teacher of the class, a
 * student or family of the class, or anyone else.
 */
export type PaperReader = 'author' | 'presidenza' | 'class_teacher' | 'class_member' | 'other';

export type PaperAccess = 'write' | 'read' | 'none';

/** What a reader may do with the papers of an assessment, released or not. */
export function paperAccess(
  reader: PaperReader,
  released: boolean,
  policy: AssessmentPaperPolicy = DEFAULT_ASSESSMENT_PAPER_POLICY,
): PaperAccess {
  switch (reader) {
    case 'author':
    case 'presidenza':
      return 'write';
    case 'class_teacher':
      return released || policy.classTeachersRead ? 'read' : 'none';
    case 'class_member':
      return released ? 'read' : 'none';
    case 'other':
      return 'none';
  }
}

export type PaperReleaseCheck =
  | { ok: true }
  | {
      ok: false;
      reason: 'release_disabled' | 'too_early' | 'already_released' | 'assessment_cancelled';
      /** For `too_early`: the first day the paper may be released. */
      from?: string;
    };

/** The first day the paper may be shown to the class, or `null` when the school never allows it. */
export function paperReleaseFrom(
  assessmentDate: string,
  policy: AssessmentPaperPolicy = DEFAULT_ASSESSMENT_PAPER_POLICY,
): string | null {
  switch (policy.release) {
    case 'never':
      return null;
    case 'assessment_day':
      return assessmentDate;
    case 'day_after':
      return nextDay(assessmentDate);
  }
}

/** May the teacher release the papers to the class today? */
export function checkPaperRelease(
  assessment: { date: string; cancelled: boolean; released: boolean },
  today: string,
  policy: AssessmentPaperPolicy = DEFAULT_ASSESSMENT_PAPER_POLICY,
): PaperReleaseCheck {
  if (assessment.cancelled) return { ok: false, reason: 'assessment_cancelled' };
  if (assessment.released) return { ok: false, reason: 'already_released' };
  const from = paperReleaseFrom(assessment.date, policy);
  if (from === null) return { ok: false, reason: 'release_disabled' };
  if (today < from) return { ok: false, reason: 'too_early', from };
  return { ok: true };
}

function nextDay(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new RangeError(`expected a YYYY-MM-DD date, got ${date}`);
  const day = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + 1));
  return day.toISOString().slice(0, 10);
}
