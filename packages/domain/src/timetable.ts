/**
 * The weekly timetable (orario) of a class: which teaching post is in which hour of which
 * weekday, between two dates. From it: the hours a teacher has to sign today, and the annual
 * timetable (monte ore) on which the validity of the year is computed.
 */
export interface TimetableEntry {
  /** ISO weekday: 1 = Monday … 7 = Sunday. */
  weekday: number;
  /** Hour of the school day (1 = first hour). */
  slot: number;
  durationMinutes: number;
  validFrom: string;
  /** Inclusive; `null` = until further notice. */
  validTo: string | null;
}

/**
 * Teaching weeks in a year for the annual timetable: the national ordinamenti define annual
 * hours as weekly hours × 33 (e.g. DPR 89/2010 for licei). A parameter, not a constant.
 */
export const DEFAULT_TEACHING_WEEKS = 33;

/** ISO weekday of a YYYY-MM-DD date: 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const day = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    : null;
  if (!day || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date) {
    throw new RangeError(`expected a YYYY-MM-DD date, got ${date}`);
  }
  return ((day.getUTCDay() + 6) % 7) + 1;
}

export function isValidOn(
  entry: Pick<TimetableEntry, 'validFrom' | 'validTo'>,
  date: string,
): boolean {
  return entry.validFrom <= date && (entry.validTo === null || entry.validTo >= date);
}

/** Entries that apply on `date`: valid then, and on its weekday. */
export function entriesOn<T extends TimetableEntry>(entries: readonly T[], date: string): T[] {
  const weekday = isoWeekday(date);
  return entries.filter((e) => e.weekday === weekday && isValidOn(e, date));
}

/** Two validity ranges share at least one day. */
export function rangesOverlap(
  a: Pick<TimetableEntry, 'validFrom' | 'validTo'>,
  b: Pick<TimetableEntry, 'validFrom' | 'validTo'>,
): boolean {
  return (
    (a.validTo === null || a.validTo >= b.validFrom) &&
    (b.validTo === null || b.validTo >= a.validFrom)
  );
}

/**
 * Minutes of lesson a class has in a week. Co-teaching puts two entries in the same hour: the
 * class has that hour once, so entries are counted once per weekday and slot.
 */
export function weeklyMinutes(entries: readonly TimetableEntry[]): number {
  const hours = new Map<string, number>();
  for (const e of entries) {
    const key = `${e.weekday}|${e.slot}`;
    hours.set(key, Math.max(hours.get(key) ?? 0, e.durationMinutes));
  }
  return [...hours.values()].reduce((sum, minutes) => sum + minutes, 0);
}

/**
 * Annual timetable (monte ore annuale) from the timetable valid on `on`; `null` when there is no
 * timetable then, so the caller falls back to a number entered by the school.
 */
export function annualMinutesFromTimetable(
  entries: readonly TimetableEntry[],
  on: string,
  weeks: number = DEFAULT_TEACHING_WEEKS,
): number | null {
  const valid = entries.filter((e) => isValidOn(e, on));
  if (valid.length === 0) return null;
  return weeklyMinutes(valid) * weeks;
}

/** Columns of a timetable file from a timetabling program (one row per hour); `durata` optional. */
export const TIMETABLE_COLUMNS = ['classe', 'giorno', 'ora', 'materia', 'docente'] as const;

const WEEKDAY_NAMES: Record<string, number> = {
  lun: 1,
  lunedi: 1,
  lunedì: 1,
  mar: 2,
  martedi: 2,
  martedì: 2,
  mer: 3,
  mercoledi: 3,
  mercoledì: 3,
  gio: 4,
  giovedi: 4,
  giovedì: 4,
  ven: 5,
  venerdi: 5,
  venerdì: 5,
  sab: 6,
  sabato: 6,
  dom: 7,
  domenica: 7,
};

export interface TimetableRow {
  level: number;
  section: string;
  weekday: number;
  slot: number;
  subject: string;
  teacher: string;
  durationMinutes: number;
}

export type TimetableRowResult =
  | { ok: true; row: TimetableRow }
  | { ok: false; messages: string[] };

/**
 * One row of a timetable file: class («4B», «4ª B»), day (1-7 or «lun», «martedì»…), hour,
 * subject name, teacher (email), optional duration in minutes (60 by default).
 */
export function parseTimetableRow(record: Readonly<Record<string, string>>): TimetableRowResult {
  const messages: string[] = [];
  const cls = (record.classe ?? '').replace(/ª|°/g, '').replace(/\s+/g, '').toUpperCase();
  const classMatch = /^(\d)([A-Z]{1,3})$/.exec(cls);
  if (!classMatch) messages.push(`Classe non riconosciuta: «${record.classe ?? ''}».`);
  const day = (record.giorno ?? '').trim().toLowerCase();
  const weekday = /^[1-7]$/.test(day) ? Number(day) : WEEKDAY_NAMES[day];
  if (!weekday) messages.push(`Giorno non riconosciuto: «${record.giorno ?? ''}».`);
  const slot = Number(record.ora);
  if (!Number.isInteger(slot) || slot < 1 || slot > 12)
    messages.push(`Ora non valida: «${record.ora ?? ''}» (da 1 a 12).`);
  const durationText = (record.durata ?? '').trim();
  const durationMinutes = durationText === '' ? 60 : Number(durationText);
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 240)
    messages.push(`Durata non valida: «${durationText}» (minuti).`);
  const subject = (record.materia ?? '').trim();
  if (!subject) messages.push('Manca la materia.');
  const teacher = (record.docente ?? '').trim().toLowerCase();
  if (!teacher) messages.push('Manca il docente (email).');
  if (messages.length > 0 || !classMatch || !weekday) return { ok: false, messages };
  return {
    ok: true,
    row: {
      level: Number(classMatch[1]),
      section: classMatch[2] as string,
      weekday,
      slot,
      subject,
      teacher,
      durationMinutes,
    },
  };
}

/**
 * Clashes inside the file: the same class twice in an hour, or the same teacher in two classes
 * in the same hour. Returns the indexes of the rows that clash with an earlier one, and why.
 */
export function timetableClashes(rows: readonly (TimetableRow | null)[]): Map<number, string> {
  const result = new Map<number, string>();
  const classHours = new Map<string, number>();
  const teacherHours = new Map<string, number>();
  rows.forEach((r, i) => {
    if (!r) return;
    const classKey = `${r.level}${r.section}|${r.weekday}|${r.slot}`;
    const teacherKey = `${r.teacher}|${r.weekday}|${r.slot}`;
    const earlierClass = classHours.get(classKey);
    const earlierTeacher = teacherHours.get(teacherKey);
    if (earlierClass !== undefined)
      result.set(i, `La classe ha già quell’ora alla riga ${earlierClass + 2}.`);
    else if (earlierTeacher !== undefined)
      result.set(
        i,
        `Il docente è già in un’altra classe in quell’ora (riga ${earlierTeacher + 2}).`,
      );
    classHours.set(classKey, classHours.get(classKey) ?? i);
    teacherHours.set(teacherKey, teacherHours.get(teacherKey) ?? i);
  });
  return result;
}
