import type { CoverDashboard } from '@registro/contracts';
import { absenceCovers } from '@registro/domain/src/cover';
import { type CoverDayInput, coverDay, type DayCover } from '@registro/domain/src/cover-day';
import { toCsv } from '@registro/domain/src/csv';
import { isoWeekday } from '@registro/domain/src/timetable';
import { toWhom } from './labels';
import type { SchoolData } from './school';
import { type DayWork, emptyDay, type SubstitutionsWork } from './tool';

/** Today in Italy, as the school counts days (YYYY-MM-DD). */
export function todayInItaly(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(now);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The next day with lessons in the timetable (Sundays and days with no lesson skipped). */
export function nextSchoolDay(school: SchoolData, date: string, step: 1 | -1): string {
  const weekdays = new Set(school.lessons.map((l) => l.weekday));
  let d = addDays(date, step);
  for (let i = 0; i < 7 && weekdays.size > 0 && !weekdays.has(isoWeekday(d)); i++)
    d = addDays(d, step);
  return d;
}

/** «giovedì 5 novembre 2026». */
export function longDate(date: string): string {
  return new Intl.DateTimeFormat('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`));
}

/** «3ª ora», with the bell time when the school gave it. */
export function hourLabel(school: SchoolData, slot: number): string {
  const bell = school.bells.find((b) => b.slot === slot);
  return bell ? `${slot}ª ora (${bell.start}-${bell.end})` : `${slot}ª ora`;
}

export const dayOf = (work: SubstitutionsWork, date: string): DayWork =>
  work.days[date] ?? emptyDay();

/**
 * Substitutions in the month before this day: the school's count from its file, plus those chosen
 * here on the earlier days of the same month, so the load is spread as the register spreads it.
 */
export function monthlyCounts(work: SubstitutionsWork, date: string): Record<string, number> {
  const counts = { ...work.school.substitutionsThisMonth };
  for (const day of Object.keys(work.days)) {
    if (day.slice(0, 7) !== date.slice(0, 7) || day >= date) continue;
    // The hours covered that day by the engine: a choice whose absence was taken back is not one.
    const covered = coverDay({
      ...dayInput(work, day, {}),
      campusId: null,
    }).covered;
    for (const c of covered) counts[c.substituteId] = (counts[c.substituteId] ?? 0) + 1;
  }
  return counts;
}

/** The input of the engine of the register (`coverDay`) for a day of the work. */
export function dayInput(
  work: SubstitutionsWork,
  date: string,
  substitutionsThisMonth: Record<string, number> = monthlyCounts(work, date),
): CoverDayInput {
  const s = work.school;
  const day = dayOf(work, date);
  return {
    date,
    teachers: s.teachers,
    classes: s.classes,
    lessons: s.lessons,
    availability: s.availability,
    availabilityTypes: s.availabilityTypes,
    absences: day.absences,
    classesAway: day.classesAway,
    owedMinutes: s.owedMinutes,
    substitutionsThisMonth,
    choices: day.choices,
    criteria: s.criteria,
    options: s.options,
    campusId: work.campusId,
  };
}

export const coverOfWork = (work: SubstitutionsWork, date: string): DayCover =>
  coverDay(dayInput(work, date));

/** The register's dashboard read as the tool shows it: the same shape, the same engine. */
export function coverOfRegister(board: CoverDashboard): DayCover {
  return {
    date: board.date,
    // Reasons the tool does not know yet are kept and shown as they come (new values may be added).
    uncovered: board.uncovered.map((h) => ({
      ...h,
      candidates: h.candidates.map((c) => ({
        ...c,
        reasons: c.reasons as DayCover['uncovered'][number]['candidates'][number]['reasons'],
      })),
    })),
    covered: board.covered.map((h) => ({
      ...h,
      kind: h.kind === 'anticipation' ? ('anticipation' as const) : ('cover' as const),
    })),
    resolved: board.resolved,
    classChanges: board.classChanges,
  };
}

/** What a covered hour says in words. */
export function coverText(h: DayCover['covered'][number]): string {
  return h.kind === 'anticipation'
    ? `anticipo di ${h.substituteName} (fa ora la sua ${h.movedSlot}ª ora, la classe esce prima)`
    : `supplenza ${toWhom(h.substituteName)}`;
}

/** The day in a few lines, to paste in a chat or an email («Copia»). */
export function dayText(school: SchoolData, cover: DayCover, campusName: string | null): string {
  const absent = [
    ...new Set(
      [...cover.uncovered, ...cover.covered, ...cover.resolved].map((h) => h.absentTeacherName),
    ),
  ];
  const head = [
    `Supplenze · ${longDate(cover.date)}${campusName ? ` · ${campusName}` : ''}`,
    absent.length ? `assenti: ${absent.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const rows = [
    ...cover.uncovered.map((h) => ({
      h,
      text:
        h.candidates.length === 0
          ? 'nessuno disponibile'
          : `da coprire, proposti: ${h.candidates
              .slice(0, 3)
              .map((c) => c.displayName)
              .join(', ')}`,
    })),
    ...cover.covered.map((h) => ({ h, text: coverText(h) })),
    ...cover.resolved.map((h) => ({
      h,
      text: h.kind === 'late_entry' ? 'entrata posticipata' : 'uscita anticipata',
    })),
  ].sort((a, b) => a.h.slot - b.h.slot || a.h.className.localeCompare(b.h.className, 'it'));
  return [
    head,
    ...rows.map(
      ({ h, text }) =>
        `${hourLabel(school, h.slot)} · ${h.className} (${h.absentTeacherName}) → ${text}`,
    ),
  ].join('\n');
}

export interface SignatureRow {
  absent: string;
  className: string;
  slot: number;
  /** Empty: still to cover, to write by hand. */
  substitute: string;
  note: string;
}

/**
 * The signature sheet (foglio firme) of the presidenza: every hour of the absences, by absent
 * teacher and hour, with who covers it; the hours still uncovered left blank, to write by hand.
 */
export function signatureRows(cover: DayCover): SignatureRow[] {
  return [
    ...cover.covered.map((h) => ({
      absent: h.absentTeacherName,
      className: h.className,
      slot: h.slot,
      substitute: h.substituteName,
      note: h.kind === 'anticipation' ? 'anticipo' : '',
    })),
    ...cover.uncovered.map((h) => ({
      absent: h.absentTeacherName,
      className: h.className,
      slot: h.slot,
      substitute: '',
      note: '',
    })),
    ...cover.resolved.map((h) => ({
      absent: h.absentTeacherName,
      className: h.className,
      slot: h.slot,
      substitute: '',
      note: h.kind === 'late_entry' ? 'entrata posticipata' : 'uscita anticipata',
    })),
  ].sort((a, b) => a.absent.localeCompare(b.absent, 'it') || a.slot - b.slot);
}

/** The signature sheet as a spreadsheet (CSV for Italian Excel). */
export function signatureCsv(cover: DayCover, withSignatures: boolean): string {
  const head = ['Assente', 'Classe', 'Ora', 'In sostituzione', 'Nota'];
  return toCsv([
    withSignatures ? [...head, 'Firma'] : head,
    ...signatureRows(cover).map((r) => {
      const row = [r.absent, r.className, r.slot, r.substitute, r.note];
      return withSignatures ? [...row, ''] : row;
    }),
  ]);
}

export interface DeskRow {
  slot: number;
  className: string;
  room: string | null;
  /** Who arrives, or what happens: never who is absent nor why (SUB-9). */
  arrives: string;
  /** Nobody yet: the class is to watch until someone arrives. */
  toWatch: boolean;
}

/**
 * The day's sheet for the collaboratori scolastici (SUB-9): class, room, hour and who arrives; the
 * classes to watch; never the absent teachers, the subjects, the candidates or any reason.
 */
export function deskRows(school: SchoolData, cover: DayCover): DeskRow[] {
  const room = new Map(school.classes.map((c) => [c.id, c.room]));
  return [
    ...cover.covered.map((h) => ({
      slot: h.slot,
      className: h.className,
      room: room.get(h.classGroupId) ?? null,
      arrives: h.substituteName,
      toWatch: false,
    })),
    ...cover.uncovered.map((h) => ({
      slot: h.slot,
      className: h.className,
      room: room.get(h.classGroupId) ?? null,
      arrives: '',
      toWatch: true,
    })),
  ].sort((a, b) => a.slot - b.slot || a.className.localeCompare(b.className, 'it'));
}

/** «entra alla 2ª ora», «esce dopo la 4ª ora», «non ha lezione». */
export function classChangeText(change: DayCover['classChanges'][number]): string {
  if (change.atSlot === 0) return 'oggi non ha lezione';
  return change.kind === 'late_entry'
    ? `entra alla ${change.atSlot}ª ora`
    : `esce dopo la ${change.atSlot}ª ora`;
}

/** Who is free hour by hour, for «Chi è disponibile, ora per ora». */
export function freeByHour(
  school: SchoolData,
  work: SubstitutionsWork,
  date: string,
  cover: DayCover = coverOfWork(work, date),
): { slot: number; teachers: { name: string; note: string }[] }[] {
  const weekday = isoWeekday(date);
  const today = school.lessons.filter((l) => l.weekday === weekday);
  const slots = [...new Set(today.map((l) => l.slot))].sort((a, b) => a - b);
  const day = dayOf(work, date);
  const absentAt = (id: string, slot: number) =>
    day.absences.some(
      (a) =>
        a.teacherId === id && absenceCovers({ startsOn: date, endsOn: date, ...a }, date, slot),
    );
  // Who already covers a class in that hour is no longer at disposal.
  const covering = new Set(cover.covered.map((h) => `${h.substituteId}:${h.slot}`));
  const typeName = new Map(school.availabilityTypes.map((t) => [t.id, t.name]));
  return slots.map((slot) => ({
    slot,
    teachers: school.availability
      .filter(
        (a) =>
          a.weekday === weekday &&
          a.slot === slot &&
          !absentAt(a.teacherId, slot) &&
          !covering.has(`${a.teacherId}:${slot}`),
      )
      .map((a) => ({
        name: school.teachers.find((t) => t.id === a.teacherId)?.name ?? a.teacherId,
        note: a.typeId ? (typeName.get(a.typeId) ?? 'a disposizione') : 'a disposizione',
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'it')),
  }));
}
