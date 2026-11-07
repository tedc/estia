import type { TimetablePlanning } from '@registro/contracts';
import {
  describePreparation,
  describeSetup,
  type PreparedInput,
  prepareSolverInput,
  type ReportNames,
  solveTimetable,
} from '@registro/domain';

type Planning = Omit<TimetablePlanning, 'problems'>;

/** The input of the generator from the data of a year; null without the school week. */
export function prepareFrom(
  planning: Planning,
  options: { seed: number; iterations: number },
): PreparedInput | null {
  const s = planning.settings;
  if (!s) return null;
  return prepareSolverInput(
    { ...s, weights: s.weights ?? null },
    planning.posts,
    planning.teachers.flatMap((t) => (t.terms ? [{ teacherId: t.teacherId, ...t.terms }] : [])),
    options,
  );
}

/** Names for the report in Italian, from the same data. */
export function namesOf(
  planning: Planning,
  lessonPosts: Record<string, string[]> = {},
): ReportNames {
  const classes = new Map(planning.posts.map((p) => [p.classGroupId, p.className]));
  const teachers = new Map(planning.teachers.map((t) => [t.teacherId, t.name]));
  const rooms = new Map(planning.rooms.map((r) => [r.id, r.name]));
  const posts = new Map(planning.posts.map((p) => [p.teachingId, p]));
  const postOf = (id: string) => {
    const p = posts.get(id);
    return p ? `${p.className}, ${p.subjectName} (${p.teacherName})` : 'Cattedra non più presente';
  };
  return {
    classOf: (id) => classes.get(id) ?? 'Classe',
    teacherOf: (id) => teachers.get(id) ?? 'Docente',
    roomOf: (id) => rooms.get(id) ?? 'Aula',
    postOf,
    lessonOf: (id) => {
      const [first] = lessonPosts[id] ?? [];
      return first ? postOf(first) : 'Lezione';
    },
  };
}

/** What stops a draft today, in Italian; empty when the generator can start. */
export function readiness(planning: Planning): string[] {
  const prepared = prepareFrom(planning, { seed: 0, iterations: 0 });
  if (!prepared) return ['Imposta la settimana della scuola: giorni, ore del mattino e pomeriggi.'];
  const names = namesOf(planning, prepared.lessonPosts);
  if (prepared.problems.length > 0)
    return prepared.problems.map((p) => describePreparation(p, names));
  // Without moves the generator only checks the data: hours of the classes, teachers, rooms.
  return solveTimetable(prepared.input).setup.map((p) => describeSetup(p, names));
}
