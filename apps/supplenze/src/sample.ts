import { toCsv } from '@registro/domain/src/csv';
import { isoWeekday } from '@registro/domain/src/timetable';
import { addDays } from './day';
import { SCHOOL_FILE_FORMAT, SCHOOL_FILE_VERSION, type SchoolFile } from './school';

/**
 * A school made up to try the tool: names, classes and hours are invented here and match no real
 * school or person. The timetable is built by a small rule (each hour to a subject whose teacher
 * is free), then written as the CSV a timetabling program would write, so the sample goes through
 * the same import as a real file.
 */

const DAYS = [1, 2, 3, 4, 5];
const SLOTS = [1, 2, 3, 4, 5, 6];

const CENTRAL = ['1A', '2A', '3A', '4A', '5A', '1B', '2B', '3B'];
const BRANCH = ['1C', '2C', '3C', '4C'];
const CLASSES = [...CENTRAL, ...BRANCH];

/** Weekly hours of each subject in every class: 30 hours. */
const SUBJECTS: [string, number][] = [
  ['Italiano', 4],
  ['Matematica', 4],
  ['Inglese', 3],
  ['Storia', 2],
  ['Scienze', 2],
  ['Fisica', 2],
  ['Arte', 2],
  ['Scienze motorie', 2],
  ['Informatica', 2],
  ['Diritto', 2],
  ['Filosofia', 2],
  ['Latino', 2],
  ['Religione', 1],
];

/** Invented teachers: who teaches what, in which classes. */
const TEACHERS: { name: string; subject: string | null; classes: string[] }[] = [
  { name: 'Anna Ferri', subject: 'Italiano', classes: ['1A', '2A', '3A', '4A'] },
  { name: 'Paolo Neri', subject: 'Italiano', classes: ['5A', '1B', '2B', '3B'] },
  { name: 'Chiara Galli', subject: 'Italiano', classes: BRANCH },
  { name: 'Marco Riva', subject: 'Matematica', classes: ['1A', '2A', '3A', '4A'] },
  { name: 'Elena Costa', subject: 'Matematica', classes: ['5A', '1B', '2B', '3B'] },
  { name: 'Luca Fontana', subject: 'Matematica', classes: BRANCH },
  { name: 'Sara Moretti', subject: 'Inglese', classes: ['1A', '2A', '3A', '4A', '5A', '1B'] },
  { name: 'Davide Greco', subject: 'Inglese', classes: ['2B', '3B', ...BRANCH] },
  { name: 'Irene Marini', subject: 'Storia', classes: CENTRAL.slice(0, 6) },
  { name: 'Tommaso Villa', subject: 'Storia', classes: [...CENTRAL.slice(6), ...BRANCH] },
  { name: 'Giulia Bassi', subject: 'Scienze', classes: CENTRAL.slice(0, 6) },
  { name: 'Matteo Serra', subject: 'Scienze', classes: [...CENTRAL.slice(6), ...BRANCH] },
  { name: 'Laura Testa', subject: 'Fisica', classes: CENTRAL.slice(0, 6) },
  { name: 'Andrea Longo', subject: 'Fisica', classes: [...CENTRAL.slice(6), ...BRANCH] },
  { name: 'Silvia Rinaldi', subject: 'Arte', classes: CENTRAL.slice(0, 6) },
  { name: 'Fabio Caruso', subject: 'Arte', classes: [...CENTRAL.slice(6), ...BRANCH] },
  { name: 'Marta Fabbri', subject: 'Scienze motorie', classes: CENTRAL.slice(0, 6) },
  { name: 'Stefano Pace', subject: 'Scienze motorie', classes: [...CENTRAL.slice(6), ...BRANCH] },
  { name: 'Valeria Monti', subject: 'Informatica', classes: CENTRAL.slice(0, 6) },
  { name: 'Roberto Sala', subject: 'Informatica', classes: [...CENTRAL.slice(6), ...BRANCH] },
  { name: 'Federica Lodi', subject: 'Diritto', classes: CENTRAL.slice(0, 6) },
  { name: 'Nicola Bruni', subject: 'Diritto', classes: [...CENTRAL.slice(6), ...BRANCH] },
  { name: 'Alessia Conti', subject: 'Filosofia', classes: CENTRAL.slice(0, 6) },
  { name: 'Giorgio Pellegrini', subject: 'Filosofia', classes: [...CENTRAL.slice(6), ...BRANCH] },
  { name: 'Beatrice Orlando', subject: 'Latino', classes: CENTRAL.slice(0, 6) },
  { name: 'Simone Gentile', subject: 'Latino', classes: [...CENTRAL.slice(6), ...BRANCH] },
  // One teacher of religion for the whole school: both plessi, so «verifica la sede».
  { name: 'Francesco Ricci', subject: 'Religione', classes: CLASSES },
  // Support posts, in co-presence with the class's lessons.
  { name: 'Martina Leone', subject: null, classes: ['2A'] },
  { name: 'Emanuele Rossetti', subject: null, classes: ['3C'] },
  // Teachers of the «organico di potenziamento»: no class, hours at disposal.
  { name: 'Claudia Ferraro', subject: null, classes: [] },
  { name: 'Alberto Mancini', subject: null, classes: [] },
];

const SUPPORT_HOURS = 9;
const emailOf = (name: string) =>
  `${name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '.')}@scuola.example`;

interface SampleLesson {
  classe: string;
  giorno: number;
  ora: number;
  materia: string;
  docente: string;
  sostegno: boolean;
}

function buildTimetable(): SampleLesson[] {
  const teacherOf = new Map<string, string>();
  for (const t of TEACHERS)
    if (t.subject) for (const c of t.classes) teacherOf.set(`${c}|${t.subject}`, emailOf(t.name));
  const left = new Map(CLASSES.map((c) => [c, new Map(SUBJECTS)]));
  const busy = new Set<string>();
  const lessons: SampleLesson[] = [];
  DAYS.forEach((day, d) => {
    for (const slot of SLOTS) {
      // Rotate the classes so no class always picks first.
      const order = CLASSES.map((_, i) => CLASSES[(i + d * 3 + slot) % CLASSES.length] as string);
      for (const classe of order) {
        const remaining = left.get(classe) as Map<string, number>;
        const todayCount = (subject: string) =>
          lessons.filter((l) => l.classe === classe && l.giorno === day && l.materia === subject)
            .length;
        const pick = [...remaining.entries()]
          .filter(([subject, hours]) => hours > 0 && todayCount(subject) < 2)
          .sort((a, b) => b[1] - a[1])
          .map(([subject]) => subject)
          .find((subject) => !busy.has(`${teacherOf.get(`${classe}|${subject}`)}|${day}|${slot}`));
        if (!pick) continue;
        const docente = teacherOf.get(`${classe}|${pick}`) as string;
        busy.add(`${docente}|${day}|${slot}`);
        remaining.set(pick, (remaining.get(pick) ?? 0) - 1);
        lessons.push({ classe, giorno: day, ora: slot, materia: pick, docente, sostegno: false });
      }
    }
  });
  // Support teachers follow their class for some hours of the week.
  for (const t of TEACHERS.filter((t) => !t.subject && t.classes.length > 0)) {
    const email = emailOf(t.name);
    const classe = t.classes[0] as string;
    const hours = lessons
      .filter((l) => l.classe === classe && !busy.has(`${email}|${l.giorno}|${l.ora}`))
      .filter((_, i) => i % 3 !== 2)
      .slice(0, SUPPORT_HOURS);
    for (const h of hours) {
      busy.add(`${email}|${h.giorno}|${h.ora}`);
      lessons.push({ ...h, docente: email, materia: 'Sostegno', sostegno: true });
    }
  }
  return lessons;
}

const TIMETABLE = buildTimetable();

/** The sample timetable as a CSV (the register's columns, `;` as Italian Excel writes it). */
export function sampleTimetableCsv(): string {
  return toCsv([
    ['classe', 'giorno', 'ora', 'materia', 'docente', 'sostegno', 'aula'],
    ...TIMETABLE.map((l) => [
      l.classe,
      l.giorno,
      l.ora,
      l.materia,
      l.docente,
      l.sostegno ? 'sì' : '',
      `Aula ${l.classe}`,
    ]),
  ]);
}

/** A day with lessons from `date` on: today, or the next school day. */
export function sampleDay(date: string): string {
  let d = date;
  while (isoWeekday(d) > 5) d = addDays(d, 1);
  return d;
}

/** The school file of the sample, with absences on `date` (a school day). */
export function sampleSchoolFile(date: string): SchoolFile {
  const weekday = isoWeekday(date);
  const free = (email: string) =>
    SLOTS.filter(
      (slot) =>
        !TIMETABLE.some((l) => l.docente === email && l.giorno === weekday && l.ora === slot),
    );
  const disposizione: NonNullable<SchoolFile['disposizione']> = [];
  for (const t of TEACHERS) {
    const email = emailOf(t.name);
    if (t.classes.length === 0) {
      // Potenziamento: most of the week at disposal.
      for (const giorno of DAYS)
        for (const ora of SLOTS.filter((_, i) => (i + giorno) % 3 !== 0))
          disposizione.push({ docente: email, giorno, ora, tipo: 'Potenziamento' });
    } else if (!t.subject) {
      // The «D» hours of a support teacher.
      for (const giorno of DAYS) {
        const slot = SLOTS.find(
          (s) => !TIMETABLE.some((l) => l.docente === email && l.giorno === giorno && l.ora === s),
        );
        if (slot)
          disposizione.push({ docente: email, giorno, ora: slot, tipo: 'Ora D del sostegno' });
      }
    }
  }
  // A few teachers with an hour of project or an untyped hour at disposal on the day.
  TEACHERS.filter((t) => t.subject && t.classes.length < 6).forEach((t, i) => {
    const email = emailOf(t.name);
    const slot = free(email)[i % 2];
    if (slot)
      disposizione.push({
        docente: email,
        giorno: weekday,
        ora: slot,
        tipo: i % 3 === 0 ? 'Progetto' : null,
      });
  });
  return {
    formato: SCHOOL_FILE_FORMAT,
    versione: SCHOOL_FILE_VERSION,
    scuola: 'Istituto di prova «Estia» (dati inventati)',
    plessi: ['Centrale', 'Succursale'],
    docenti: TEACHERS.map((t) => ({ docente: emailOf(t.name), nome: t.name })),
    classi: CLASSES.map((c) => ({
      classe: c,
      plesso: BRANCH.includes(c) ? 'Succursale' : 'Centrale',
      aula: `Aula ${c}`,
    })),
    tipiDisposizione: ['Potenziamento', 'Ora D del sostegno', 'Progetto'],
    disposizione,
    opzioni: {
      anticipi: true,
      entratePosticipate: true,
      usciteAnticipate: true,
      colonnaFirme: true,
    },
    bancaOre: [
      { docente: emailOf('Laura Testa'), minuti: 50 },
      { docente: emailOf('Roberto Sala'), minuti: 20 },
    ],
    supplenzeDelMese: [
      { docente: emailOf('Claudia Ferraro'), numero: 4 },
      { docente: emailOf('Alberto Mancini'), numero: 1 },
      { docente: emailOf('Silvia Rinaldi'), numero: 2 },
    ],
    campanelle: SLOTS.map((ora) => ({
      ora,
      inizio: `${String(7 + ora).padStart(2, '0')}:00`,
      fine: `${String(8 + ora).padStart(2, '0')}:00`,
    })),
    assenze: [
      { data: date, docente: emailOf('Anna Ferri'), dalle: null, alle: null },
      { data: date, docente: emailOf('Luca Fontana'), dalle: 1, alle: 3 },
      { data: date, docente: emailOf('Sara Moretti'), dalle: null, alle: null },
      { data: date, docente: emailOf('Martina Leone'), dalle: null, alle: null },
    ],
    classiFuori: [{ data: date, classe: '3B', dalle: null, alle: null }],
  };
}

/** Who the sample makes absent, for the tests and the help page. */
export const SAMPLE_ABSENT = ['Anna Ferri', 'Luca Fontana', 'Sara Moretti', 'Martina Leone'];
