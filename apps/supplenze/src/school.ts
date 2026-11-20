import {
  type CoverOptions,
  checkCoverCriteria,
  DEFAULT_COVER_CRITERIA,
  DEFAULT_COVER_OPTIONS,
} from '@registro/domain/src/cover';
import type {
  DayAvailability,
  DayClass,
  DayLesson,
  DayTeacher,
} from '@registro/domain/src/cover-day';
import { csvRecords } from '@registro/domain/src/csv';
import {
  parseTimetableRow,
  TIMETABLE_COLUMNS,
  timetableClashes,
} from '@registro/domain/src/timetable';
import type { CoverCriterion } from '@registro/domain/src/vocabulary';
import { z } from 'zod';

/**
 * What «Supplenze» knows of a school when it works alone: the weekly timetable (from the CSV a
 * timetabling program writes, the columns of the register's import) and, from a JSON file with a
 * version, the names of the teachers, the plessi, the hours at disposal with the school's types,
 * the order of the criteria, the choices on moving classes, the hour bank. All invented by whoever
 * fills the files: nothing comes from another tool.
 */
export interface SchoolData {
  name: string;
  campuses: { id: string; name: string }[];
  teachers: DayTeacher[];
  classes: (DayClass & { room: string | null })[];
  lessons: DayLesson[];
  availability: DayAvailability[];
  /** In the school's order: the first type is proposed first. */
  availabilityTypes: { id: string; name: string }[];
  criteria: CoverCriterion[];
  options: CoverOptions;
  /** Whether the printed sheet has a column for the signature (else a list for the desk). */
  sheetSignatures: boolean;
  owedMinutes: Record<string, number>;
  substitutionsThisMonth: Record<string, number>;
  /** The bell times of the hours, «08:00»-«09:00»; empty: hours shown by number only. */
  bells: { slot: number; start: string; end: string }[];
}

export const emptySchool = (): SchoolData => ({
  name: '',
  campuses: [],
  teachers: [],
  classes: [],
  lessons: [],
  availability: [],
  availabilityTypes: [],
  criteria: [...DEFAULT_COVER_CRITERIA],
  options: { ...DEFAULT_COVER_OPTIONS },
  sheetSignatures: true,
  owedMinutes: {},
  substitutionsThisMonth: {},
  bells: [],
});

const yes = (value: string | undefined) =>
  ['si', 'sì', 'x', '1', 'true', 'vero', 'sostegno'].includes((value ?? '').trim().toLowerCase());

export type TimetableImport =
  | {
      ok: true;
      lessons: DayLesson[];
      classes: { id: string; name: string; section: string; room: string | null }[];
      teacherIds: string[];
      rows: number;
    }
  | { ok: false; messages: string[] };

/** The class as the timetable writes it («4B»): its id in the tool. */
export const classIdOf = (level: number, section: string) => `${level}${section}`;

/**
 * The weekly timetable from a CSV: `classe`, `giorno`, `ora`, `materia`, `docente` (the
 * register's `TIMETABLE_COLUMNS`), optional `durata`, `sostegno` (sì for a support post) and
 * `aula`. Each row is read by the register's own rule (`parseTimetableRow`); clashes are refused
 * as the register refuses them. All the errors at once, by line.
 */
export function importTimetable(csv: string): TimetableImport {
  const { header, records } = csvRecords(csv);
  const missing = TIMETABLE_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length > 0)
    return {
      ok: false,
      messages: [
        `Mancano le colonne: ${missing.join(', ')}. Servono ${TIMETABLE_COLUMNS.join(', ')}.`,
      ],
    };
  if (records.length === 0) return { ok: false, messages: ['Il file non ha righe di orario.'] };
  const parsed = records.map((r) => parseTimetableRow(r));
  const rows = parsed.map((p) => (p.ok ? p.row : null));
  // A support post is in the class together with the lesson of the hour (co-presence): the
  // register's rule of the clashes counts the class for the other rows only, the teacher for all.
  const support = records.map((r) => yes(r.sostegno));
  const clashes = timetableClashes(rows.map((r, i) => (support[i] ? null : r)));
  const asTeacher = timetableClashes(
    rows.map((r, i) => (r && support[i] ? { ...r, section: `${r.section}|${i}` } : r)),
  );
  for (const [i, why] of asTeacher) if (support[i] && !clashes.has(i)) clashes.set(i, why);
  const messages: string[] = [];
  parsed.forEach((p, i) => {
    if (!p.ok) messages.push(`Riga ${i + 2}: ${p.messages.join(' ')}`);
    const clash = clashes.get(i);
    if (clash) messages.push(`Riga ${i + 2}: ${clash}`);
  });
  if (messages.length > 0) return { ok: false, messages };
  const classes = new Map<
    string,
    { id: string; name: string; section: string; room: string | null }
  >();
  const lessons: DayLesson[] = [];
  rows.forEach((row, i) => {
    if (!row) return;
    const record = records[i] ?? {};
    const classId = classIdOf(row.level, row.section);
    const room = (record.aula ?? '').trim() || null;
    const known = classes.get(classId);
    classes.set(classId, {
      id: classId,
      name: `${row.level}ª ${row.section}`,
      section: row.section,
      room: known?.room ?? room,
    });
    const support = yes(record.sostegno);
    lessons.push({
      teachingId: `${row.teacher}|${classId}|${row.subject}${support ? '|sostegno' : ''}`,
      weekday: row.weekday,
      slot: row.slot,
      classGroupId: classId,
      teacherId: row.teacher,
      subjectName: row.subject,
      support,
      durationMinutes: row.durationMinutes,
    });
  });
  return {
    ok: true,
    lessons,
    classes: [...classes.values()].sort((a, b) => a.id.localeCompare(b.id, 'it')),
    teacherIds: [...new Set(lessons.map((l) => l.teacherId))],
    rows: lessons.length,
  };
}

const WEEKDAYS: Record<string, number> = {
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
};

const Weekday = z.union([
  z.number().int().min(1).max(7),
  z
    .string()
    .transform((s) => WEEKDAYS[s.trim().toLowerCase()] ?? Number(s))
    .pipe(z.number().int().min(1).max(7)),
]);
const Slot = z.number().int().min(1).max(12);
const Teacher = z
  .string()
  .trim()
  .min(1)
  .transform((s) => s.toLowerCase());
const Time = z.string().regex(/^\d{2}:\d{2}$/);
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Span = { dalle: Slot.nullable().optional(), alle: Slot.nullable().optional() };

/** The format of the school file (a JSON with a version): Italian keys, as people read it. */
export const SCHOOL_FILE_FORMAT = 'estia-supplenze-scuola';
export const SCHOOL_FILE_VERSION = 1;

export const SchoolFileSchema = z.object({
  formato: z.literal(SCHOOL_FILE_FORMAT),
  versione: z.literal(SCHOOL_FILE_VERSION),
  scuola: z.string().trim().max(120).default(''),
  plessi: z.array(z.string().trim().min(1).max(80)).default([]),
  docenti: z
    .array(z.object({ docente: Teacher, nome: z.string().trim().min(1).max(120) }))
    .default([]),
  classi: z
    .array(
      z.object({
        classe: z.string().trim().min(1),
        plesso: z.string().trim().nullable().optional(),
        aula: z.string().trim().max(40).nullable().optional(),
      }),
    )
    .default([]),
  tipiDisposizione: z.array(z.string().trim().min(1).max(60)).default([]),
  disposizione: z
    .array(
      z.object({
        docente: Teacher,
        giorno: Weekday,
        ora: Slot,
        tipo: z.string().trim().nullable().optional(),
      }),
    )
    .default([]),
  criteri: z.array(z.string()).optional(),
  opzioni: z
    .object({
      anticipi: z.boolean().optional(),
      entratePosticipate: z.boolean().optional(),
      usciteAnticipate: z.boolean().optional(),
      colonnaFirme: z.boolean().optional(),
    })
    .default({}),
  bancaOre: z.array(z.object({ docente: Teacher, minuti: z.number().int() })).default([]),
  supplenzeDelMese: z
    .array(z.object({ docente: Teacher, numero: z.number().int().min(0) }))
    .default([]),
  campanelle: z.array(z.object({ ora: Slot, inizio: Time, fine: Time })).default([]),
  assenze: z.array(z.object({ data: Day, docente: Teacher, ...Span })).default([]),
  classiFuori: z
    .array(z.object({ data: Day, classe: z.string().trim().min(1), ...Span }))
    .default([]),
});
export type SchoolFile = z.input<typeof SchoolFileSchema>;

/** Absences and classes away of the days, from the school file. */
export interface FileDays {
  absences: { date: string; teacherId: string; fromSlot: number | null; toSlot: number | null }[];
  classesAway: {
    date: string;
    classGroupId: string;
    fromSlot: number | null;
    toSlot: number | null;
  }[];
}

export type SchoolFileRead =
  | {
      ok: true;
      school: Omit<SchoolData, 'lessons' | 'classes'> & {
        classCampus: Record<string, { campusId: string | null; room: string | null }>;
      };
      days: FileDays;
    }
  | { ok: false; messages: string[] };

const normalClass = (raw: string) => raw.replace(/ª|°/g, '').replace(/\s+/g, '').toUpperCase();
const slug = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Reads the school file; never throws, says what is wrong in Italian. */
export function readSchoolFile(text: string): SchoolFileRead {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, messages: ['Il file non è un JSON.'] };
  }
  const format = (raw as { formato?: unknown } | null)?.formato;
  if (format !== SCHOOL_FILE_FORMAT)
    return {
      ok: false,
      messages: [
        `Non è un file della scuola per Supplenze (manca «formato»: «${SCHOOL_FILE_FORMAT}»).`,
      ],
    };
  const version = (raw as { versione?: unknown }).versione;
  if (typeof version === 'number' && version > SCHOOL_FILE_VERSION)
    return { ok: false, messages: ['Il file è di una versione più nuova: aggiorna la pagina.'] };
  const parsed = SchoolFileSchema.safeParse(raw);
  if (!parsed.success)
    return {
      ok: false,
      messages: parsed.error.issues.map((i) => `${i.path.join(' › ') || 'file'}: ${i.message}`),
    };
  const f = parsed.data;
  const criteria = checkCoverCriteria(f.criteri ?? DEFAULT_COVER_CRITERIA);
  if (!criteria.ok)
    return {
      ok: false,
      messages: [
        criteria.reason === 'unknown_criterion'
          ? 'criteri: c’è un criterio che lo strumento non conosce.'
          : 'criteri: un criterio è scritto due volte.',
      ],
    };
  const campuses = [...new Set(f.plessi)].map((name) => ({ id: slug(name) || name, name }));
  const campusByName = new Map(campuses.map((c) => [c.name.toLowerCase(), c.id]));
  const types = [...new Set(f.tipiDisposizione)].map((name) => ({ id: slug(name) || name, name }));
  const typeByName = new Map(types.map((t) => [t.name.toLowerCase(), t.id]));
  const messages: string[] = [];
  const classCampus: Record<string, { campusId: string | null; room: string | null }> = {};
  for (const c of f.classi) {
    const plesso = c.plesso?.trim() ?? '';
    const campusId = plesso ? (campusByName.get(plesso.toLowerCase()) ?? null) : null;
    if (plesso && !campusId) messages.push(`classi: il plesso «${plesso}» non è tra i plessi.`);
    classCampus[normalClass(c.classe)] = { campusId, room: c.aula?.trim() || null };
  }
  const availability: DayAvailability[] = f.disposizione.map((d) => {
    const tipo = d.tipo?.trim() ?? '';
    const typeId = tipo ? (typeByName.get(tipo.toLowerCase()) ?? null) : null;
    if (tipo && !typeId) messages.push(`disposizione: il tipo «${tipo}» non è tra i tipi.`);
    return { teacherId: d.docente, weekday: d.giorno, slot: d.ora, typeId };
  });
  if (messages.length > 0) return { ok: false, messages: [...new Set(messages)] };
  const total = (rows: { docente: string; value: number }[]) => {
    const result: Record<string, number> = {};
    for (const r of rows) result[r.docente] = (result[r.docente] ?? 0) + r.value;
    return result;
  };
  return {
    ok: true,
    school: {
      name: f.scuola,
      campuses,
      teachers: f.docenti.map((d) => ({ id: d.docente, name: d.nome })),
      classCampus,
      availability,
      availabilityTypes: types,
      criteria: criteria.criteria,
      options: {
        ...DEFAULT_COVER_OPTIONS,
        anticipations: f.opzioni.anticipi ?? DEFAULT_COVER_OPTIONS.anticipations,
        lateEntries: f.opzioni.entratePosticipate ?? DEFAULT_COVER_OPTIONS.lateEntries,
        earlyExits: f.opzioni.usciteAnticipate ?? DEFAULT_COVER_OPTIONS.earlyExits,
      },
      sheetSignatures: f.opzioni.colonnaFirme ?? true,
      owedMinutes: total(f.bancaOre.map((b) => ({ docente: b.docente, value: b.minuti }))),
      substitutionsThisMonth: total(
        f.supplenzeDelMese.map((b) => ({ docente: b.docente, value: b.numero })),
      ),
      bells: f.campanelle.map((b) => ({ slot: b.ora, start: b.inizio, end: b.fine })),
    },
    days: {
      absences: f.assenze.map((a) => ({
        date: a.data,
        teacherId: a.docente,
        fromSlot: a.dalle ?? null,
        toSlot: a.alle ?? null,
      })),
      classesAway: f.classiFuori.map((a) => ({
        date: a.data,
        classGroupId: normalClass(a.classe),
        fromSlot: a.dalle ?? null,
        toSlot: a.alle ?? null,
      })),
    },
  };
}

/**
 * Puts the timetable and the school file together: the classes of the timetable with their plesso
 * and room, every teacher of the timetable with a name (the file's, or the one in the timetable).
 */
export function mergeSchool(
  timetable: Extract<TimetableImport, { ok: true }>,
  file: Extract<SchoolFileRead, { ok: true }>['school'] | null,
  previous: SchoolData = emptySchool(),
): SchoolData {
  const base = file ?? {
    ...previous,
    classCampus: {} as Record<string, { campusId: string | null; room: string | null }>,
  };
  const names = new Map(base.teachers.map((t) => [t.id, t.name]));
  const teachers = [...new Set([...base.teachers.map((t) => t.id), ...timetable.teacherIds])].map(
    (id) => ({ id, name: names.get(id) ?? id }),
  );
  teachers.sort((a, b) => a.name.localeCompare(b.name, 'it'));
  const previousCampus = new Map(previous.classes.map((c) => [c.id, c]));
  return {
    name: base.name,
    campuses: base.campuses,
    teachers,
    classes: timetable.classes.map((c) => ({
      ...c,
      campusId: base.classCampus[c.id]?.campusId ?? previousCampus.get(c.id)?.campusId ?? null,
      room: base.classCampus[c.id]?.room ?? c.room ?? previousCampus.get(c.id)?.room ?? null,
    })),
    lessons: timetable.lessons,
    availability: base.availability,
    availabilityTypes: base.availabilityTypes,
    criteria: base.criteria,
    options: base.options,
    sheetSignatures: base.sheetSignatures,
    owedMinutes: base.owedMinutes,
    substitutionsThisMonth: base.substitutionsThisMonth,
    bells: base.bells,
  };
}

/** The school file of the data the tool has now, to keep or to pass on. */
export function schoolFileOf(school: SchoolData, days: FileDays): SchoolFile {
  const campusName = new Map(school.campuses.map((c) => [c.id, c.name]));
  const typeName = new Map(school.availabilityTypes.map((t) => [t.id, t.name]));
  return {
    formato: SCHOOL_FILE_FORMAT,
    versione: SCHOOL_FILE_VERSION,
    scuola: school.name,
    plessi: school.campuses.map((c) => c.name),
    docenti: school.teachers.map((t) => ({ docente: t.id, nome: t.name })),
    classi: school.classes.map((c) => ({
      classe: c.id,
      plesso: c.campusId ? (campusName.get(c.campusId) ?? null) : null,
      aula: c.room,
    })),
    tipiDisposizione: school.availabilityTypes.map((t) => t.name),
    disposizione: school.availability.map((a) => ({
      docente: a.teacherId,
      giorno: a.weekday,
      ora: a.slot,
      tipo: a.typeId ? (typeName.get(a.typeId) ?? null) : null,
    })),
    criteri: [...school.criteria],
    opzioni: {
      anticipi: school.options.anticipations,
      entratePosticipate: school.options.lateEntries,
      usciteAnticipate: school.options.earlyExits,
      colonnaFirme: school.sheetSignatures,
    },
    bancaOre: Object.entries(school.owedMinutes).map(([docente, minuti]) => ({ docente, minuti })),
    supplenzeDelMese: Object.entries(school.substitutionsThisMonth).map(([docente, numero]) => ({
      docente,
      numero,
    })),
    campanelle: school.bells.map((b) => ({ ora: b.slot, inizio: b.start, fine: b.end })),
    assenze: days.absences.map((a) => ({
      data: a.date,
      docente: a.teacherId,
      dalle: a.fromSlot,
      alle: a.toSlot,
    })),
    classiFuori: days.classesAway.map((a) => ({
      data: a.date,
      classe: a.classGroupId,
      dalle: a.fromSlot,
      alle: a.toSlot,
    })),
  };
}

/** The timetable back to the CSV it came from (the register's columns), to keep with the file. */
export function timetableCsvOf(school: SchoolData): string[][] {
  const rows = [['classe', 'giorno', 'ora', 'materia', 'docente', 'durata', 'sostegno', 'aula']];
  const room = new Map(school.classes.map((c) => [c.id, c.room ?? '']));
  for (const l of [...school.lessons].sort(
    (a, b) =>
      a.weekday - b.weekday || a.slot - b.slot || a.classGroupId.localeCompare(b.classGroupId),
  ))
    rows.push([
      l.classGroupId,
      String(l.weekday),
      String(l.slot),
      l.subjectName,
      l.teacherId,
      String(l.durationMinutes),
      l.support ? 'sì' : '',
      room.get(l.classGroupId) ?? '',
    ]);
  return rows;
}
