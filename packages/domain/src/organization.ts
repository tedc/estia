/**
 * The organigram of a school year: standing assignments (incarichi) of the staff. Working groups
 * and committees are collegial bodies; class coordinators are designated on the class.
 */
import type { StaffAssignmentKind } from './vocabulary';

/** The kinds tied to one class: the class tutors. */
export const CLASS_ASSIGNMENT_KINDS: readonly StaffAssignmentKind[] = [
  'pcto_tutor',
  'work_placement_tutor',
];

export type AssignmentProblem =
  | 'campus_required'
  | 'class_required'
  | 'class_not_allowed'
  | 'dates_out_of_order'
  | 'outside_school_year';

/**
 * What is wrong with an assignment, or null: the head of a plesso names the plesso, the PCTO
 * tutor names the class, only the class tutors name a class, and the dates fall in the school
 * year, in order.
 */
export function staffAssignmentProblem(input: {
  kind: StaffAssignmentKind;
  classGroupId: string | null;
  campusId: string | null;
  startsOn: string;
  endsOn: string | null;
  year: { startsOn: string; endsOn: string };
}): AssignmentProblem | null {
  if (input.kind === 'site_head' && input.campusId === null) return 'campus_required';
  if (input.kind === 'pcto_tutor' && input.classGroupId === null) return 'class_required';
  if (input.classGroupId !== null && !CLASS_ASSIGNMENT_KINDS.includes(input.kind))
    return 'class_not_allowed';
  if (input.endsOn !== null && input.endsOn < input.startsOn) return 'dates_out_of_order';
  if (input.startsOn < input.year.startsOn || input.startsOn > input.year.endsOn)
    return 'outside_school_year';
  if (input.endsOn !== null && input.endsOn > input.year.endsOn) return 'outside_school_year';
  return null;
}

/** Whether an assignment stands on `date`: started, not ended, not cancelled. */
export function assignmentStandsOn(
  assignment: { startsOn: string; endsOn: string | null; cancelled: boolean },
  date: string,
): boolean {
  return (
    !assignment.cancelled &&
    assignment.startsOn <= date &&
    (assignment.endsOn === null || assignment.endsOn >= date)
  );
}
