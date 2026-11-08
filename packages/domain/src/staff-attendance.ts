import { addDays, nationalHolidaysBetween } from './calendar';
import { parseCsv } from './csv';
import { isoWeekday } from './timetable';
import { CALENDAR_CLOSURE_KINDS, type CalendarClosureKind } from './vocabulary';

/**
 * Presenze del personale (PERS-13): the service timetable of each person (turni e rientri), the
 * clock-ins of the day, and from them lateness, overtime and recoveries in the hour bank.
 *
 * Paper and digital side by side: a school may keep the paper sign-in sheet (foglio firme), which
 * the office transcribes, take the clock-ins of a badge reader (a file of the device or a push of
 * its API), or both. Every school decides; a correction by hand is always possible, with a reason.
 */

/** How the school records presence: the paper sheet, the clock-ins of a reader, or both. */
export const CLOCK_RECORDINGS = ['paper', 'digital', 'both'] as const;
export type ClockRecording = (typeof CLOCK_RECORDINGS)[number];

/**
 * Where a clock-in comes from: transcribed from the paper sheet (`sheet`), read from the file of
 * the badge reader (`device`), pushed by the reader's API (`api`), a correction by hand with a
 * reason (`manual`). Add at the end, never rename.
 */
export const CLOCK_SOURCES = ['sheet', 'device', 'api', 'manual'] as const;
export type ClockSource = (typeof CLOCK_SOURCES)[number];

export const CLOCK_DIRECTIONS = ['in', 'out'] as const;
export type ClockDirection = (typeof CLOCK_DIRECTIONS)[number];

/** A block of the service timetable: the morning shift (turno) or an afternoon return (rientro). */
export const SCHEDULE_KINDS = ['shift', 'return'] as const;
export type ScheduleKind = (typeof SCHEDULE_KINDS)[number];

/**
 * The files of badge readers the register reads (drivers): `csv` is badge, date, time and
 * direction (or badge, date and time together, direction). Add at the end, never rename.
 */
export const CLOCK_FILE_FORMATS = ['csv'] as const;
export type ClockFileFormat = (typeof CLOCK_FILE_FORMATS)[number];

/** Where a rest request (riposo compensativo) stands. */
export const REST_REQUEST_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type RestRequestStatus = (typeof REST_REQUEST_STATUSES)[number];

/** The school's choices on presence of the personnel (contrattazione integrativa, CCNL). */
export interface StaffAttendancePolicy {
  /** Paper sign-in sheet, clock-ins of a reader, or both. */
  recording: ClockRecording;
  /** A shortfall of the day up to these minutes is not owed (franchigia). */
  toleranceMinutes: number;
  /** Minutes over the timetable below this are not overtime. */
  overtimeMinimumMinutes: number;
  /** Overtime counts in whole blocks of these minutes (1 = every minute). */
  overtimeBlockMinutes: number;
  /**
   * The kinds of school closure that are a day off for the personnel; on the others (a closure
   * decided by the council, the vacations) the timetable is due and missing hours are owed.
   */
  offClosureKinds: readonly CalendarClosureKind[];
}

/**
 * The register as it started: paper and reader both, no tolerance, overtime from the first minute,
 * only the patron saint's day off besides national holidays. Every value is the school's to change.
 */
export const DEFAULT_STAFF_ATTENDANCE_POLICY: Readonly<StaffAttendancePolicy> = {
  recording: 'both',
  toleranceMinutes: 0,
  overtimeMinimumMinutes: 0,
  overtimeBlockMinutes: 1,
  offClosureKinds: ['local_holiday'],
};

/** A stored value of the school, read safely: unknown values fall back to the default. */
export function clockRecordingOf(value: string): ClockRecording {
  return (CLOCK_RECORDINGS as readonly string[]).includes(value)
    ? (value as ClockRecording)
    : DEFAULT_STAFF_ATTENDANCE_POLICY.recording;
}

/** The closure kinds the register knows, in its order; unknown values are skipped. */
export function knownClosureKinds(values: readonly string[]): CalendarClosureKind[] {
  return CALENDAR_CLOSURE_KINDS.filter((k) => values.includes(k));
}

/** The sources a school takes under its choice; a correction by hand is always possible. */
export function clockSourcesFor(recording: ClockRecording): readonly ClockSource[] {
  if (recording === 'paper') return ['sheet', 'manual'];
  if (recording === 'digital') return ['device', 'api', 'manual'];
  return CLOCK_SOURCES;
}

export type ClockInRefusal = 'source_not_used' | 'reason_required';

/** Whether a clock-in from this source is taken; a correction by hand needs its reason. */
export function checkClockIn(
  input: { source: ClockSource; reason?: string | null },
  policy: Pick<StaffAttendancePolicy, 'recording'>,
): { ok: true } | { ok: false; reason: ClockInRefusal } {
  if (!clockSourcesFor(policy.recording).includes(input.source))
    return { ok: false, reason: 'source_not_used' };
  if (input.source === 'manual' && (input.reason ?? '').trim().length < 3)
    return { ok: false, reason: 'reason_required' };
  return { ok: true };
}

/** `HH:MM` (or `HH:MM:SS`) as minutes from midnight. */
export function minutesOfDay(time: string): number {
  const [h, m] = time.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

export interface ScheduleBlock {
  weekday: number;
  kind: ScheduleKind;
  /** `HH:MM`. */
  startsAt: string;
  endsAt: string;
  validFrom: string;
  validTo: string | null;
}

const validOn = (b: Pick<ScheduleBlock, 'validFrom' | 'validTo'>, date: string) =>
  b.validFrom <= date && (b.validTo === null || b.validTo >= date);

/** The blocks of the timetable in force on `date`, by start. */
export function scheduleOn<T extends ScheduleBlock>(blocks: readonly T[], date: string): T[] {
  const weekday = isoWeekday(date);
  return blocks
    .filter((b) => b.weekday === weekday && validOn(b, date))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export type ScheduleRefusal = 'ends_before_start' | 'ends_before_valid' | 'overlaps';

/**
 * A new block must end after it starts and not overlap, on the same weekday and in the same
 * period, another block of the person still in force.
 */
export function checkScheduleBlock(
  block: ScheduleBlock,
  existing: readonly ScheduleBlock[],
): { ok: true } | { ok: false; reason: ScheduleRefusal } {
  if (minutesOfDay(block.endsAt) <= minutesOfDay(block.startsAt))
    return { ok: false, reason: 'ends_before_start' };
  if (block.validTo !== null && block.validTo < block.validFrom)
    return { ok: false, reason: 'ends_before_valid' };
  const overlaps = existing.some(
    (e) =>
      e.weekday === block.weekday &&
      e.validFrom <= (block.validTo ?? '9999-12-31') &&
      block.validFrom <= (e.validTo ?? '9999-12-31') &&
      minutesOfDay(e.startsAt) < minutesOfDay(block.endsAt) &&
      minutesOfDay(block.startsAt) < minutesOfDay(e.endsAt),
  );
  return overlaps ? { ok: false, reason: 'overlaps' } : { ok: true };
}

export interface Punch {
  /** `HH:MM`. */
  time: string;
  direction: ClockDirection;
}

/**
 * How a day went: `off` (nothing due: no timetable, a holiday, a closure that is a day off),
 * `absent` (an absence recorded: ferie, illness, a permit), `worked` (computed), `closed` (a
 * closure on which the hours are due: missing ones are owed), `future` (not over yet). Two are
 * anomalies the office corrects before closing the month: `missing` (no clock-in on a working day)
 * and `unpaired` (an entry without exit, or the other way).
 */
export const ATTENDANCE_DAY_STATUSES = [
  'off',
  'absent',
  'worked',
  'closed',
  'future',
  'missing',
  'unpaired',
] as const;
export type AttendanceDayStatus = (typeof ATTENDANCE_DAY_STATUSES)[number];

export interface AttendanceDayInput {
  date: string;
  /** The blocks of the timetable in force that day (`scheduleOn`). */
  blocks: readonly Pick<ScheduleBlock, 'startsAt' | 'endsAt'>[];
  /** The clock-ins of the day that stand (not cancelled). */
  punches: readonly Punch[];
  /** Approved rest (riposo compensativo) taken that day, in minutes. */
  restMinutes?: number;
  /** A whole-day absence recorded for the person. */
  absent?: boolean;
  /** A closure of the whole school that day, if any. */
  closure?: CalendarClosureKind | null;
}

export interface AttendanceDay {
  date: string;
  status: AttendanceDayStatus;
  /** Minutes the timetable asks for (less rest taken). */
  expectedMinutes: number;
  /** Minutes between entries and exits. */
  workedMinutes: number;
  /** Minutes of late entry into the blocks of the timetable (shown, not owed by themselves). */
  lateMinutes: number;
  /** Minutes owed: the shortfall of the day beyond the tolerance. */
  owedMinutes: number;
  /** Minutes of overtime: the surplus from the minimum, in whole blocks. */
  overtimeMinutes: number;
}

function intervalsOf(punches: readonly Punch[]): {
  intervals: [number, number][];
  paired: boolean;
} {
  const sorted = [...punches].sort(
    (a, b) =>
      a.time.localeCompare(b.time) ||
      (a.direction === b.direction ? 0 : a.direction === 'in' ? -1 : 1),
  );
  const intervals: [number, number][] = [];
  let open: number | null = null;
  let paired = true;
  for (const p of sorted) {
    const t = minutesOfDay(p.time);
    if (p.direction === 'in') {
      if (open !== null) paired = false;
      open = t;
    } else if (open === null) paired = false;
    else {
      intervals.push([open, t]);
      open = null;
    }
  }
  if (open !== null) paired = false;
  return { intervals, paired };
}

/**
 * The day of a person under the school's choices. The day is netted: who enters ten minutes late
 * and stays ten minutes more owes nothing; lateness is shown anyway. A national holiday or a
 * closure that is a day off asks for nothing, and whatever is worked then is overtime.
 */
export function attendanceDay(
  input: AttendanceDayInput,
  policy: StaffAttendancePolicy = DEFAULT_STAFF_ATTENDANCE_POLICY,
  today?: string,
): AttendanceDay {
  const { intervals, paired } = intervalsOf(input.punches);
  const workedMinutes = intervals.reduce((sum, [a, b]) => sum + (b - a), 0);
  const holiday = nationalHolidaysBetween(input.date, input.date).length > 0;
  const dayOff =
    holiday ||
    (input.closure != null && policy.offClosureKinds.includes(input.closure)) ||
    input.blocks.length === 0;
  const timetable = input.blocks.reduce(
    (sum, b) => sum + minutesOfDay(b.endsAt) - minutesOfDay(b.startsAt),
    0,
  );
  const expectedMinutes =
    dayOff || input.absent ? 0 : Math.max(0, timetable - (input.restMinutes ?? 0));
  let lateMinutes = 0;
  if (!dayOff && !input.absent)
    for (const b of input.blocks) {
      const start = minutesOfDay(b.startsAt);
      const end = minutesOfDay(b.endsAt);
      const first = intervals
        .filter(([a, z]) => z > start && a < end)
        .map(([a]) => Math.max(a, start))
        .sort((x, y) => x - y)[0];
      if (first !== undefined) lateMinutes += first - start;
    }
  const day = (status: AttendanceDayStatus, owed = 0, overtime = 0): AttendanceDay => ({
    date: input.date,
    status,
    expectedMinutes,
    workedMinutes,
    lateMinutes,
    owedMinutes: owed,
    overtimeMinutes: overtime,
  });
  if (today !== undefined && input.date >= today) return day('future');
  if (!paired) return day('unpaired');
  const closedDay = input.closure != null && !dayOff;
  if (!dayOff && !input.absent && expectedMinutes > 0 && input.punches.length === 0)
    return closedDay ? day('closed', owedOf(expectedMinutes, policy)) : day('missing');
  const delta = workedMinutes - expectedMinutes;
  const owed = delta < 0 ? owedOf(-delta, policy) : 0;
  const overtime = delta > 0 ? overtimeOf(delta, policy) : 0;
  const status: AttendanceDayStatus = closedDay
    ? 'closed'
    : input.absent
      ? 'absent'
      : dayOff && workedMinutes === 0
        ? 'off'
        : 'worked';
  return day(status, owed, overtime);
}

const owedOf = (shortfall: number, policy: StaffAttendancePolicy) =>
  shortfall > policy.toleranceMinutes ? shortfall : 0;

function overtimeOf(surplus: number, policy: StaffAttendancePolicy): number {
  if (surplus < policy.overtimeMinimumMinutes) return 0;
  const block = Math.max(1, policy.overtimeBlockMinutes);
  return Math.floor(surplus / block) * block;
}

export interface StaffAttendanceTotals {
  expectedMinutes: number;
  workedMinutes: number;
  lateMinutes: number;
  owedMinutes: number;
  overtimeMinutes: number;
  /** Days with `missing` or `unpaired`: to correct before the month is closed. */
  anomalies: number;
}

/** The totals of a month (or any run of days). */
export function attendanceTotals(days: readonly AttendanceDay[]): StaffAttendanceTotals {
  return days.reduce<StaffAttendanceTotals>(
    (t, d) => ({
      expectedMinutes: t.expectedMinutes + d.expectedMinutes,
      workedMinutes: t.workedMinutes + d.workedMinutes,
      lateMinutes: t.lateMinutes + d.lateMinutes,
      owedMinutes: t.owedMinutes + d.owedMinutes,
      overtimeMinutes: t.overtimeMinutes + d.overtimeMinutes,
      anomalies: t.anomalies + (d.status === 'missing' || d.status === 'unpaired' ? 1 : 0),
    }),
    {
      expectedMinutes: 0,
      workedMinutes: 0,
      lateMinutes: 0,
      owedMinutes: 0,
      overtimeMinutes: 0,
      anomalies: 0,
    },
  );
}

/** `YYYY-MM`. */
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The days of a month `YYYY-MM`, first to last. */
export function daysOfMonth(month: string): string[] {
  const first = `${month}-01`;
  const days: string[] = [];
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) days.push(d);
  return days;
}

/** The last day of a month `YYYY-MM`. */
export function lastDayOfMonth(month: string): string {
  return daysOfMonth(month).at(-1) as string;
}

export type MonthClosingRefusal = 'month_not_over' | 'anomalies_open';

/**
 * A month is closed into the hour bank only once it is over and every day is clear: a missing
 * clock-in or an entry without exit is corrected first, by hand and with a reason.
 */
export function checkMonthClosing(
  month: string,
  totals: Pick<StaffAttendanceTotals, 'anomalies'>,
  today: string,
): { ok: true } | { ok: false; reason: MonthClosingRefusal } {
  if (lastDayOfMonth(month) >= today) return { ok: false, reason: 'month_not_over' };
  if (totals.anomalies > 0) return { ok: false, reason: 'anomalies_open' };
  return { ok: true };
}

export type RestRequestRefusal = 'not_enough_credit' | 'minutes_not_positive';

/**
 * Rest (riposo compensativo) is taken from the overtime credited in the hour bank: the minutes
 * asked, plus those already asked and pending, may not exceed the credit.
 */
export function checkRestRequest(
  minutes: number,
  credit: number,
  pendingMinutes = 0,
): { ok: true } | { ok: false; reason: RestRequestRefusal } {
  if (minutes <= 0) return { ok: false, reason: 'minutes_not_positive' };
  if (minutes + pendingMinutes > credit) return { ok: false, reason: 'not_enough_credit' };
  return { ok: true };
}

export interface ClockFileRow {
  /** Line in the file, from 1. */
  line: number;
  badge: string;
  date: string;
  time: string;
  direction: ClockDirection;
}

export interface ClockFileError {
  line: number;
  reason: 'bad_date' | 'bad_time' | 'bad_direction' | 'bad_badge' | 'too_few_fields';
}

const IN_WORDS = new Set(['E', 'I', 'IN', 'ENTRATA', 'INGRESSO']);
const OUT_WORDS = new Set(['U', 'O', 'OUT', 'USCITA']);

function dateOf(value: string): string | null {
  const v = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const it = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v);
  const date = iso
    ? `${iso[1]}-${iso[2]}-${iso[3]}`
    : it
      ? `${it[3]}-${(it[2] as string).padStart(2, '0')}-${(it[1] as string).padStart(2, '0')}`
      : null;
  if (!date) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
    ? date
    : null;
}

function timeOf(value: string): string | null {
  const m = /^([01]?\d|2[0-3])[:.]?([0-5]\d)(?:[:.][0-5]\d)?$/.exec(value.trim());
  return m ? `${(m[1] as string).padStart(2, '0')}:${m[2]}` : null;
}

/**
 * Reads the file of a badge reader (driver `csv`): one clock-in per line, as badge; date; time;
 * direction (E/I/IN/ENTRATA, U/O/OUT/USCITA), or badge; date and time together; direction. A
 * header line is skipped; a line that cannot be read is reported with its number, never guessed.
 * «Da verificare»: the formats of the readers most used in schools.
 */
export function parseClockFile(
  text: string,
  format: ClockFileFormat = 'csv',
): { rows: ClockFileRow[]; errors: ClockFileError[] } {
  const rows: ClockFileRow[] = [];
  const errors: ClockFileError[] = [];
  if (format !== 'csv') return { rows, errors };
  for (const [index, fields] of parseCsv(text).entries()) {
    const line = index + 1;
    const cells = fields.map((f) => f.trim());
    let [badge, date, time, direction] = cells;
    if (cells.length === 3) {
      const [d, t] = (cells[1] as string).split(/[ T]+/);
      [badge, date, time, direction] = [cells[0], d, t, cells[2]];
    }
    if (
      badge === undefined ||
      date === undefined ||
      time === undefined ||
      direction === undefined
    ) {
      errors.push({ line, reason: 'too_few_fields' });
      continue;
    }
    const day = dateOf(date);
    if (line === 1 && !/\d/.test(date)) continue; // the header
    if (!/^[0-9A-Za-z-]{1,32}$/.test(badge)) {
      errors.push({ line, reason: 'bad_badge' });
      continue;
    }
    if (!day) {
      errors.push({ line, reason: 'bad_date' });
      continue;
    }
    const clock = timeOf(time);
    if (!clock) {
      errors.push({ line, reason: 'bad_time' });
      continue;
    }
    const word = direction.toUpperCase();
    const dir: ClockDirection | null = IN_WORDS.has(word)
      ? 'in'
      : OUT_WORDS.has(word)
        ? 'out'
        : null;
    if (!dir) {
      errors.push({ line, reason: 'bad_direction' });
      continue;
    }
    rows.push({ line, badge, date: day, time: clock, direction: dir });
  }
  return { rows, errors };
}
