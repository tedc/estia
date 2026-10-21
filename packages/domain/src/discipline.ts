import type { DisciplinaryBody, DisciplinaryMeasureKind } from './vocabulary';

/**
 * Disciplinary measures (Statuto delle studentesse e degli studenti, DPR 249/1998, art. 4, as
 * amended by DPR 235/2007): a removal from the school community longer than a number of days is
 * decided by the school council, not by the class council. The number is a parameter.
 */
export const DEFAULT_CLASS_COUNCIL_MAX_SUSPENSION_DAYS = 15;

export interface MeasureDraft {
  body: DisciplinaryBody;
  kind: DisciplinaryMeasureKind;
  decidedOn: string;
  startsOn: string | null;
  endsOn: string | null;
  days: number | null;
}

export type MeasureCheck =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'days_required'
        | 'days_not_allowed'
        | 'start_required'
        | 'dates_out_of_order'
        | 'body_not_competent';
    };

const SUSPENSIONS: readonly DisciplinaryMeasureKind[] = [
  'suspension',
  'suspension_with_attendance',
];

/**
 * A suspension has its days and its first day; other measures carry no days. Dates in order:
 * decided, then started, then ended. Beyond the class council's limit, only the school council
 * decides.
 */
export function checkDisciplinaryMeasure(
  draft: MeasureDraft,
  classCouncilMaxDays: number = DEFAULT_CLASS_COUNCIL_MAX_SUSPENSION_DAYS,
): MeasureCheck {
  const suspension = SUSPENSIONS.includes(draft.kind);
  if (suspension && (draft.days === null || draft.days < 1))
    return { ok: false, reason: 'days_required' };
  if (!suspension && draft.days !== null) return { ok: false, reason: 'days_not_allowed' };
  if (suspension && draft.startsOn === null) return { ok: false, reason: 'start_required' };
  if (
    (draft.startsOn !== null && draft.startsOn < draft.decidedOn) ||
    (draft.endsOn !== null && (draft.startsOn === null || draft.endsOn < draft.startsOn))
  )
    return { ok: false, reason: 'dates_out_of_order' };
  if (suspension && draft.body === 'class_council' && (draft.days as number) > classCouncilMaxDays)
    return { ok: false, reason: 'body_not_competent' };
  return { ok: true };
}

/**
 * Days within which a family (or the student of age) may appeal a measure to the organo di
 * garanzia, from the day it was decided (DPR 249/1998, art. 5, c. 1: 15 days from the
 * communication; «Da verificare»: from the decision is the conservative reading). A parameter.
 */
export const DEFAULT_APPEAL_DAYS = 15;

export type AppealCheck = { ok: true } | { ok: false; reason: 'appeal_out_of_time' };

/** Whether an appeal filed on `filedOn` is in time for a measure decided on `decidedOn`. */
export function checkAppeal(
  decidedOn: string,
  filedOn: string,
  days: number = DEFAULT_APPEAL_DAYS,
): AppealCheck {
  const last = new Date(Date.parse(`${decidedOn}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return filedOn <= last ? { ok: true } : { ok: false, reason: 'appeal_out_of_time' };
}

/** A recorded measure, for the days it keeps the student away from lessons. */
export interface MeasureSpan {
  kind: DisciplinaryMeasureKind;
  startsOn: string | null;
  endsOn: string | null;
  days: number | null;
}

/**
 * The days a suspension keeps the student away from lessons: from `startsOn` to `endsOn` when
 * set, otherwise `days` lesson days from `startsOn` (`lessonDays`: the class's lesson days in
 * order). A suspension «con obbligo di frequenza» keeps the student in class: no days.
 */
export function suspensionDays(measure: MeasureSpan, lessonDays: readonly string[]): string[] {
  if (measure.kind !== 'suspension' || !measure.startsOn) return [];
  const from = measure.startsOn;
  if (measure.endsOn) {
    const to = measure.endsOn;
    return lessonDays.filter((d) => d >= from && d <= to);
  }
  return lessonDays.filter((d) => d >= from).slice(0, measure.days ?? 0);
}
