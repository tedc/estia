'use client';

import type { ClassSubjectAbsences } from '@registro/contracts';
import { hours } from '@/lib/format';

type Totals = ClassSubjectAbsences['students'][number];

/**
 * The hours of a subject a student missed (REG-9), next to their name in the roll call and in the
 * grade book: nothing when none. The full list is in the student's card, «Nelle mie ore».
 */
export function SubjectHours({
  totals,
  subjectName,
}: {
  totals: Totals | undefined;
  subjectName: string;
}) {
  if (!totals || totals.missedMinutes === 0) return null;
  const text = `${hours(totals.missedMinutes)} perse di ${subjectName} su ${hours(totals.heldMinutes)}`;
  return (
    <span className="tag amber" title={text}>
      <span aria-hidden="true">{hours(totals.missedMinutes)}</span>
      <span className="sr-only">{text}</span>
    </span>
  );
}
