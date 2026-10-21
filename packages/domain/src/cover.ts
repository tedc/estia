/**
 * Staff absences and cover (ore scoperte, supplenze): which hours of an absent teacher are left
 * without anyone, and who can take them, best first.
 */

export interface StaffAbsenceDraft {
  startsOn: string;
  endsOn: string;
  /** Only for one day: the hours of absence. `null` = the whole day. */
  fromSlot: number | null;
  toSlot: number | null;
}

export type StaffAbsenceCheck =
  | { ok: true }
  | { ok: false; reason: 'dates_out_of_order' | 'slots_invalid' };

export function checkStaffAbsence(draft: StaffAbsenceDraft): StaffAbsenceCheck {
  if (draft.endsOn < draft.startsOn) return { ok: false, reason: 'dates_out_of_order' };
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

/** Whether an absence takes this hour of this day. */
export function absenceCovers(absence: StaffAbsenceDraft, date: string, slot: number): boolean {
  if (date < absence.startsOn || date > absence.endsOn) return false;
  if (absence.fromSlot === null || absence.toSlot === null) return true;
  return slot >= absence.fromSlot && slot <= absence.toSlot;
}

export interface CoverCandidate {
  teacherId: string;
  /** The hour is one of their «ore a disposizione». */
  available: boolean;
  /** Minutes they owe in the hour bank (positive = to recover). */
  owedMinutes: number;
  /** Substitutions already done this month, to spread the load. */
  substitutionsThisMonth: number;
}

/**
 * Best first: who is at disposal in that hour, then who owes the most hours (they recover them),
 * then who has covered least this month. Only free teachers are passed in.
 */
export function rankCandidates<T extends CoverCandidate>(candidates: readonly T[]): T[] {
  return [...candidates].sort(
    (a, b) =>
      Number(b.available) - Number(a.available) ||
      Math.max(0, b.owedMinutes) - Math.max(0, a.owedMinutes) ||
      a.substitutionsThisMonth - b.substitutionsThisMonth ||
      a.teacherId.localeCompare(b.teacherId),
  );
}

/** Balance of the hour bank: owed minutes minus recovered, corrections as signed. */
export function hourBankBalance(
  entries: readonly { kind: 'owed' | 'recovered' | 'adjustment'; minutes: number }[],
): number {
  return entries.reduce(
    (sum, e) =>
      sum + (e.kind === 'owed' ? e.minutes : e.kind === 'recovered' ? -e.minutes : e.minutes),
    0,
  );
}
