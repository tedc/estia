import type { TimetableWorkbook } from '@registro/domain/src/timetable-workbook';

/**
 * The names of people that come from the register stay in the page, never in the browser's copy
 * nor in the files (packages/tool-kit/AGENTS.md): a work made on the register's data keeps its
 * teachers without names, and the page puts the names back while it is open. After a reload the
 * person reads the data of the register again to see them; classes, subjects and rooms are not
 * people and stay.
 */
export type PeopleNames = ReadonlyMap<string, string>;

/** The work as it is kept: the teachers of the register without their names. */
export function withoutRegisterNames(wb: TimetableWorkbook): TimetableWorkbook {
  if (!wb.register) return wb;
  return { ...wb, teachers: wb.teachers.map((t) => ({ ...t, name: '', email: null })) };
}

/** The work as the page shows it: the names of this page, or a placeholder that says why. */
export function withRegisterNames(
  wb: TimetableWorkbook,
  names: PeopleNames | null,
): TimetableWorkbook {
  if (!wb.register) return wb;
  return {
    ...wb,
    teachers: wb.teachers.map((t, i) => ({
      ...t,
      name: names?.get(t.id) ?? `Docente ${i + 1} (nome nel registro)`,
    })),
  };
}

/** The names of the teachers of a work just read from the register. */
export function registerNamesOf(wb: TimetableWorkbook): PeopleNames {
  return new Map(wb.teachers.map((t) => [t.id, t.name]));
}
