import type { DayChoice } from '@registro/domain/src/cover-day';
import { dayOf } from './day';
import { sampleDay, sampleSchoolFile, sampleTimetableCsv } from './sample';
import {
  type FileDays,
  importTimetable,
  mergeSchool,
  readSchoolFile,
  type SchoolData,
} from './school';
import { type DayWork, emptyDay, type SubstitutionsWork, substitutionsFile } from './tool';

/** What the work does with an import: the new work, or the messages to show. */
export type Applied =
  | { ok: true; work: SubstitutionsWork; summary: string }
  | { ok: false; messages: string[] };

function withFileDays(work: SubstitutionsWork, days: FileDays): SubstitutionsWork {
  const next = { ...work.days };
  for (const a of days.absences) {
    const day = next[a.date] ?? emptyDay();
    next[a.date] = {
      ...day,
      absences: [
        ...day.absences.filter((x) => x.teacherId !== a.teacherId),
        { teacherId: a.teacherId, fromSlot: a.fromSlot, toSlot: a.toSlot },
      ],
    };
  }
  for (const a of days.classesAway) {
    const day = next[a.date] ?? emptyDay();
    next[a.date] = {
      ...day,
      classesAway: [
        ...day.classesAway.filter((x) => x.classGroupId !== a.classGroupId),
        { classGroupId: a.classGroupId, fromSlot: a.fromSlot, toSlot: a.toSlot },
      ],
    };
  }
  return { ...work, days: next };
}

/** A new weekly timetable: the school file's data stay, the classes and teachers follow it. */
export function applyTimetable(work: SubstitutionsWork, csv: string): Applied {
  const timetable = importTimetable(csv);
  if (!timetable.ok) return timetable;
  const school = mergeSchool(timetable, null, work.school);
  return {
    ok: true,
    work: { ...work, school },
    summary: `Orario importato: ${timetable.rows} ore di ${school.classes.length} classi, ${timetable.teacherIds.length} docenti.`,
  };
}

/** The school file (names, plessi, hours at disposal, criteria, absences of the days). */
export function applySchoolFile(work: SubstitutionsWork, text: string): Applied {
  const file = readSchoolFile(text);
  if (!file.ok) return file;
  const school: SchoolData =
    work.school.lessons.length > 0
      ? mergeSchool(
          {
            ok: true,
            lessons: work.school.lessons,
            classes: work.school.classes,
            teacherIds: [...new Set(work.school.lessons.map((l) => l.teacherId))],
            rows: work.school.lessons.length,
          },
          file.school,
          work.school,
        )
      : { ...work.school, ...file.school, classes: [], lessons: [] };
  return {
    ok: true,
    work: withFileDays({ ...work, school }, file.days),
    summary: `Dati della scuola importati: ${school.teachers.length} docenti, ${school.availability.length} ore a disposizione, ${file.days.absences.length} assenze.`,
  };
}

/** The invented school, with absences on today (or the next school day). */
export function loadSample(today: string): SubstitutionsWork {
  const date = sampleDay(today);
  const start: SubstitutionsWork = {
    ...substitutionsFile.empty(),
    title: 'Supplenze di prova',
    date,
  };
  const timed = applyTimetable(start, sampleTimetableCsv());
  if (!timed.ok) throw new Error(`sample timetable: ${timed.messages.join(' ')}`);
  const filled = applySchoolFile(timed.work, JSON.stringify(sampleSchoolFile(date)));
  if (!filled.ok) throw new Error(`sample school: ${filled.messages.join(' ')}`);
  return filled.work;
}

/** Changes the day on screen with `change`; empty days are not kept. */
export function updateDay(
  work: SubstitutionsWork,
  date: string,
  change: (day: DayWork) => DayWork,
): SubstitutionsWork {
  const day = change(dayOf(work, date));
  const days = { ...work.days };
  if (day.absences.length + day.classesAway.length + day.choices.length === 0) delete days[date];
  else days[date] = day;
  return { ...work, days };
}

/** A choice for an hour replaces the one before on that hour. */
export function choose(
  work: SubstitutionsWork,
  date: string,
  choice: DayChoice,
): SubstitutionsWork {
  return updateDay(work, date, (day) => ({
    ...day,
    choices: [
      ...day.choices.filter((c) => !(c.teachingId === choice.teachingId && c.slot === choice.slot)),
      choice,
    ],
  }));
}

/** «Togli»: the hour is to cover again. */
export function unchoose(
  work: SubstitutionsWork,
  date: string,
  hour: { teachingId: string; slot: number },
): SubstitutionsWork {
  return updateDay(work, date, (day) => ({
    ...day,
    choices: day.choices.filter((c) => !(c.teachingId === hour.teachingId && c.slot === hour.slot)),
  }));
}

/** An absence of the day: hours from-to, or the whole day; replaces one of the same teacher. */
export function setAbsence(
  work: SubstitutionsWork,
  date: string,
  absence: { teacherId: string; fromSlot: number | null; toSlot: number | null },
): SubstitutionsWork {
  return updateDay(work, date, (day) => ({
    ...day,
    absences: [...day.absences.filter((a) => a.teacherId !== absence.teacherId), absence],
  }));
}

/** Takes an absence back, with the choices made for its hours. */
export function removeAbsence(
  work: SubstitutionsWork,
  date: string,
  teacherId: string,
): SubstitutionsWork {
  return updateDay(work, date, (day) => ({
    ...day,
    absences: day.absences.filter((a) => a.teacherId !== teacherId),
    choices: day.choices.filter((c) => !c.teachingId.startsWith(`${teacherId}|`)),
  }));
}

export function setClassAway(
  work: SubstitutionsWork,
  date: string,
  away: { classGroupId: string; fromSlot: number | null; toSlot: number | null },
): SubstitutionsWork {
  return updateDay(work, date, (day) => ({
    ...day,
    classesAway: [...day.classesAway.filter((a) => a.classGroupId !== away.classGroupId), away],
  }));
}

export function removeClassAway(
  work: SubstitutionsWork,
  date: string,
  classGroupId: string,
): SubstitutionsWork {
  return updateDay(work, date, (day) => ({
    ...day,
    classesAway: day.classesAway.filter((a) => a.classGroupId !== classGroupId),
  }));
}

/** The days of the work as the school file writes them. */
export function fileDaysOf(work: SubstitutionsWork): FileDays {
  return {
    absences: Object.entries(work.days).flatMap(([date, d]) =>
      d.absences.map((a) => ({ date, ...a })),
    ),
    classesAway: Object.entries(work.days).flatMap(([date, d]) =>
      d.classesAway.map((a) => ({ date, ...a })),
    ),
  };
}
