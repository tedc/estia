/**
 * Field trips (uscite didattiche) and study trips of one or more days (viaggi d'istruzione):
 * participants, accompanying teachers in a minimum ratio set by the school, the authorisations
 * of the families. Participants are out of class but present; the class hours are not signed.
 */

/** One accompanying teacher every 15 students (C.M. 291/1992, to be verified): a parameter. */
export const DEFAULT_STUDENTS_PER_COMPANION = 15;

export interface TripDraft {
  startsOn: string;
  endsOn: string;
  /** Only for a trip within one day: the hours it takes. `null` = the whole day. */
  fromSlot: number | null;
  toSlot: number | null;
}

export type TripCheck =
  | { ok: true }
  | { ok: false; reason: 'dates_out_of_order' | 'outside_school_year' | 'slots_invalid' };

export function checkTrip(draft: TripDraft, year: { startsOn: string; endsOn: string }): TripCheck {
  if (draft.endsOn < draft.startsOn) return { ok: false, reason: 'dates_out_of_order' };
  if (draft.startsOn < year.startsOn || draft.endsOn > year.endsOn)
    return { ok: false, reason: 'outside_school_year' };
  const slots = draft.fromSlot !== null || draft.toSlot !== null;
  if (
    slots &&
    (draft.fromSlot === null ||
      draft.toSlot === null ||
      draft.fromSlot > draft.toSlot ||
      draft.startsOn !== draft.endsOn)
  )
    return { ok: false, reason: 'slots_invalid' };
  return { ok: true };
}

/** Companions needed for some students: at least one. */
export function requiredCompanions(
  participants: number,
  studentsPerCompanion: number = DEFAULT_STUDENTS_PER_COMPANION,
): number {
  if (participants <= 0) return 0;
  return Math.max(1, Math.ceil(participants / studentsPerCompanion));
}

/**
 * Participants with a disability per extra companion, as the register asked until the school
 * chose (one each). The C.M. 291/1992 art. 8.2 asks for a qualified companion to be designated,
 * not a fixed ratio: the school decides (`schools.trip_disability_companion_ratio`).
 */
export const DEFAULT_DISABILITY_COMPANION_RATIO = 1;

/**
 * Extra companions for the participants with a disability: one every `ratio` of them, at least
 * one if any; `null` = none added automatically (the presidenza designates who goes).
 */
export function extraCompanionsForDisability(withDisability: number, ratio: number | null): number {
  if (ratio === null || withDisability <= 0) return 0;
  return Math.ceil(withDisability / Math.max(1, ratio));
}

export interface ApprovalDraft {
  /** Participants with an accepted authorisation (or of age and consenting). */
  authorised: number;
  companions: number;
  studentsPerCompanion: number;
  /** Authorised participants with a PEI (disability). */
  withDisability?: number;
  /** The school's choice: participants with a disability per extra companion; `null` = none. */
  disabilityCompanionRatio: number | null;
  /**
   * Companions who took on the duty of supervision (HYB-2), when the school approves only after
   * the commitments; absent: not counted (the school's choice, or an older caller).
   */
  committed?: number;
}

export type ApprovalCheck =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'no_authorised_participants'
        | 'not_enough_companions'
        | 'extra_companion_required'
        | 'companion_commitment_missing';
    };

/**
 * The presidenza approves a trip with authorised participants and enough companions for them;
 * when the school asks it (HYB-2), enough of them must have taken on the duty of supervision.
 */
export function checkTripApproval(draft: ApprovalDraft): ApprovalCheck {
  if (draft.authorised === 0) return { ok: false, reason: 'no_authorised_participants' };
  const base = requiredCompanions(draft.authorised, draft.studentsPerCompanion);
  if (draft.companions < base) return { ok: false, reason: 'not_enough_companions' };
  const extra = extraCompanionsForDisability(
    draft.withDisability ?? 0,
    draft.disabilityCompanionRatio,
  );
  if (draft.companions < base + extra) return { ok: false, reason: 'extra_companion_required' };
  if (draft.committed !== undefined && draft.committed < base + extra)
    return { ok: false, reason: 'companion_commitment_missing' };
  return { ok: true };
}

/** The hours of `date` a trip takes: `null` outside it, the whole day as 1–12. */
export function tripSlotsOn(
  trip: TripDraft,
  date: string,
): { fromSlot: number; toSlot: number } | null {
  if (date < trip.startsOn || date > trip.endsOn) return null;
  return { fromSlot: trip.fromSlot ?? 1, toSlot: trip.toSlot ?? 12 };
}

/**
 * Whether a class counts as away on a trip: at least `awayPercent` of the students enrolled that
 * day are participants authorised to go (a school's criterion, 100 = all). Below it the lesson
 * goes on for who stays, and its teacher still signs the hour.
 */
export function classAwayOnTrip(enrolled: number, away: number, awayPercent: number): boolean {
  return enrolled > 0 && away > 0 && away * 100 >= enrolled * awayPercent;
}
