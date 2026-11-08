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

/**
 * What the school publishes of its organigram in Amministrazione trasparente (D.Lgs. 33/2013,
 * art. 13: the articulation of the offices, with their heads): whether it is published at all,
 * whether the leadership (principal, vicario, DSGA) is shown, which kinds of assignment, and in
 * which section. Names and assignments only: never contacts, ids or dates.
 */
export interface PublicOrganigramChoice {
  published: boolean;
  leadership: boolean;
  kinds: readonly StaffAssignmentKind[];
  sectionSlug: string;
}

/**
 * The register's suggestion, to be verified by each school: off until the presidenza turns it on
 * (nothing reached the public pages before), the leadership and the assignments that organise
 * the school; the class tutors and the «other» assignments stay inside.
 */
export const DEFAULT_PUBLIC_ORGANIGRAM: PublicOrganigramChoice = {
  published: false,
  leadership: true,
  kinds: ['deputy', 'site_head', 'strategic_function', 'referent', 'digital_animator', 'safety'],
  sectionSlug: 'organizzazione/articolazione-uffici',
};

export type LeadershipRole = 'principal' | 'vice_principal' | 'dsga';

export interface PublicOrganigram {
  sectionSlug: string;
  leadership: { displayName: string; role: LeadershipRole }[];
  assignments: {
    displayName: string;
    kind: StaffAssignmentKind;
    title: string;
    className: string | null;
    campusName: string | null;
  }[];
}

/**
 * The public version of an organigram, with the school's choice: null when the school does not
 * publish it; otherwise only the leadership (if chosen) and the assignments of the chosen kinds,
 * each reduced to name, kind, title, class and plesso.
 */
export function publicOrganigram(
  chart: {
    leadership: readonly { displayName: string; role: LeadershipRole }[];
    assignments: readonly {
      displayName: string;
      kind: StaffAssignmentKind;
      title: string;
      className: string | null;
      campusName: string | null;
    }[];
  },
  choice: PublicOrganigramChoice = DEFAULT_PUBLIC_ORGANIGRAM,
): PublicOrganigram | null {
  if (!choice.published) return null;
  return {
    sectionSlug: choice.sectionSlug,
    leadership: choice.leadership
      ? chart.leadership.map(({ displayName, role }) => ({ displayName, role }))
      : [],
    assignments: chart.assignments
      .filter((a) => choice.kinds.includes(a.kind))
      .map(({ displayName, kind, title, className, campusName }) => ({
        displayName,
        kind,
        title,
        className,
        campusName,
      })),
  };
}

/** The school year running on `date`, or else the latest begun, or else the first to come. */
export function schoolYearOn<T extends { startsOn: string; endsOn: string }>(
  years: readonly T[],
  date: string,
): T | null {
  const running = years.find((y) => y.startsOn <= date && date <= y.endsOn);
  if (running) return running;
  const sorted = [...years].sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  return sorted.filter((y) => y.startsOn <= date).at(-1) ?? sorted[0] ?? null;
}
