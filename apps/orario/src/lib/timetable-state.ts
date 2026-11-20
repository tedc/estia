import { evaluateTimetable } from '@registro/domain/src/timetable-drafts';
import type { Placement, SolverResult } from '@registro/domain/src/timetable-solver';
import {
  type PreparedWorkbook,
  placementsOfHours,
  prepareWorkbook,
  type TimetableWorkbook,
  workbookNames,
} from '@registro/domain/src/timetable-workbook';
import { useMemo } from 'react';

export type UpdateWork = (change: (wb: TimetableWorkbook) => TimetableWorkbook) => void;

export interface TimetableState {
  prepared: PreparedWorkbook;
  /** The hours of the timetable for the lessons of today's data. */
  placements: Placement[];
  /** The rules checked on the timetable as it is (after the changes by hand). */
  evaluation: SolverResult | null;
  /** The data changed since the generation: some hours have no lesson, or some lessons no hour. */
  stale: boolean;
  names: ReturnType<typeof workbookNames>;
}

/** What the page shows of the work: the generator's input and the timetable checked again. */
export function useTimetableState(wb: TimetableWorkbook): TimetableState {
  const prepared = useMemo(
    () => prepareWorkbook(wb, { seed: wb.timetable?.seed ?? 1, iterations: 0 }),
    [wb],
  );
  return useMemo(() => {
    const names = workbookNames(wb, prepared);
    if (!wb.timetable) return { prepared, placements: [], evaluation: null, stale: false, names };
    const { placements, lost } = placementsOfHours(wb.timetable.hours, prepared.lessonPosts);
    const total = prepared.input.lessons.reduce((s, l) => s + l.hours, 0);
    const stale = lost > 0 || placements.length !== total;
    const evaluation =
      stale || prepared.problems.length > 0 ? null : evaluateTimetable(prepared.input, placements);
    return {
      prepared,
      placements: evaluation?.placements ?? placements,
      evaluation,
      stale,
      names,
    };
  }, [wb, prepared]);
}
