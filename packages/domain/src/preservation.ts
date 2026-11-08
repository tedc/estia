import { addDays, nationalHolidaysBetween } from './calendar';

/**
 * The daily register of protocol goes to the preservation system (sistema di conservazione)
 * within the working day after (DPCM 3 dicembre 2013, art. 7, c. 5), once per day. How the school
 * does it is its own choice: through the conservatore the registro is linked to (`service`), or
 * by hand on the conservatore's portal, recording the id of the package it was given (`manual`).
 * Either way the office may record a delivery made by hand, when the service is down.
 */
export const PRESERVATION_MODES = ['service', 'manual'] as const;
export type PreservationMode = (typeof PRESERVATION_MODES)[number];

/** `pending` while the conservatore answers; `failed` is sent again, `sent` is final. */
export const PRESERVATION_STATUSES = ['pending', 'sent', 'failed'] as const;
export type PreservationStatus = (typeof PRESERVATION_STATUSES)[number];

export interface PreservationPolicy {
  mode: PreservationMode;
  /** Whether a day with no entry is sent too (an empty register), or skipped. */
  sendsEmptyDays: boolean;
  /** Working days after the day within which it is sent (1 = the working day after). */
  deadlineWorkingDays: number;
  /** Whether the office works on Saturday, so that Saturday counts as a working day. */
  workingSaturday: boolean;
}

/** The practice of the law: the conservatore, every day, by the next working day. */
export const DEFAULT_PRESERVATION_POLICY: PreservationPolicy = {
  mode: 'service',
  sendsEmptyDays: true,
  deadlineWorkingDays: 1,
  workingSaturday: false,
};

export type PreservationRefusal = 'register_day_not_over' | 'register_day_empty';

/**
 * Why the register of `date` may not be sent yet, or `null`: today's register is still open, and
 * an empty day is sent only if the school sends empty days.
 */
export function preservationRefusal(
  date: string,
  today: string,
  entryCount: number,
  policy: Pick<PreservationPolicy, 'sendsEmptyDays'>,
): PreservationRefusal | null {
  if (date >= today) return 'register_day_not_over';
  if (entryCount === 0 && !policy.sendsEmptyDays) return 'register_day_empty';
  return null;
}

/**
 * The last day the register of `date` may be sent: `workingDays` days later, counting the office's
 * working days: never Sunday nor the national holidays, Saturday only if the school's office works
 * on Saturday, never a day the school is closed (`closedDays`: the patron saint, the closures the
 * school entered in its calendar).
 */
export function preservationDeadline(
  date: string,
  workingDays: number,
  office: { workingSaturday: boolean; closedDays?: ReadonlySet<string> } = {
    workingSaturday: false,
  },
): string {
  let day = date;
  let left = Math.max(0, workingDays);
  while (left > 0) {
    day = addDays(day, 1);
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    if (weekday === 0 || (weekday === 6 && !office.workingSaturday)) continue;
    if (nationalHolidaysBetween(day, day).length > 0) continue;
    if (office.closedDays?.has(day)) continue;
    left -= 1;
  }
  return day;
}

export interface RegisterDay {
  date: string;
  entryCount: number;
}

export interface DueRegisterDay extends RegisterDay {
  deadline: string;
  overdue: boolean;
}

/**
 * The past days whose register still has to be sent: not sent yet (a failed or pending delivery
 * counts as not sent), empty ones only if the school sends them, with their deadline.
 */
export function registerDaysToPreserve(
  days: readonly RegisterDay[],
  sent: ReadonlySet<string>,
  today: string,
  policy: PreservationPolicy,
  closedDays: ReadonlySet<string> = new Set(),
): DueRegisterDay[] {
  return [...days]
    .filter((d) => !sent.has(d.date))
    .filter((d) => preservationRefusal(d.date, today, d.entryCount, policy) === null)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => {
      const deadline = preservationDeadline(d.date, policy.deadlineWorkingDays, {
        workingSaturday: policy.workingSaturday,
        closedDays,
      });
      return { ...d, deadline, overdue: today > deadline };
    });
}
