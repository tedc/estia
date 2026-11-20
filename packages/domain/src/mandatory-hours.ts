import type { LessonTag } from './vocabulary';

/**
 * Hours a class must reach in a year across subjects, counted from the lessons tagged for them.
 * - Educazione civica: at least 33 hours a year, within the existing timetable (L. 92/2019, art. 2,
 *   c. 3), in every class.
 * - Orientamento: modules of at least 30 hours a year in upper-secondary classes (Linee guida per
 *   l'orientamento, DM 328/2022); curricular in the last three years, possibly also
 *   extracurricular in the first two, which lessons of the register do not show.
 * Thresholds are parameters: a school's reading of the rules, not constants of this code.
 */
export interface HoursRequirement {
  tag: LessonTag;
  /** Per class level (1–5); a level missing has no requirement. */
  minutesByLevel: Readonly<Record<number, number>>;
  /** Levels where only curricular hours count (the register shows only those). */
  curricularLevels: readonly number[];
}

export const DEFAULT_HOURS_REQUIREMENTS: readonly HoursRequirement[] = [
  {
    tag: 'civic_education',
    minutesByLevel: { 1: 33 * 60, 2: 33 * 60, 3: 33 * 60, 4: 33 * 60, 5: 33 * 60 },
    curricularLevels: [1, 2, 3, 4, 5],
  },
  {
    tag: 'orientation',
    minutesByLevel: { 1: 30 * 60, 2: 30 * 60, 3: 30 * 60, 4: 30 * 60, 5: 30 * 60 },
    curricularLevels: [3, 4, 5],
  },
];

/** A lesson of the class: its tags, its length, who signed it. */
export interface TaggedLesson {
  tags: readonly LessonTag[];
  durationMinutes: number;
  signers: readonly string[];
}

export interface HoursProgress {
  tag: LessonTag;
  /** `null`: no requirement for this level. */
  requiredMinutes: number | null;
  doneMinutes: number;
  /** `null` without a requirement; 0 once reached. */
  remainingMinutes: number | null;
  /** Only curricular hours count at this level: what the register shows is the whole count. */
  curricularOnly: boolean;
  /** Minutes signed by each teacher; in co-teaching each signer is credited the hour. */
  byTeacher: { teacherId: string; minutes: number }[];
  /** Extracurricular minutes counted (activities outside the timetable, where they count). */
  extracurricularMinutes: number;
}

/** An activity of the class outside the timetable (orientation in years I and II). */
export interface ExtracurricularActivity {
  tag: LessonTag;
  minutes: number;
}

/**
 * Progress of a class of `level` towards each requirement, from its tagged lessons. A section of
 * the infanzia (level null) has no requirement (ORD-6 brings the rules of each school level).
 */
export function mandatoryHoursProgress(
  lessons: readonly TaggedLesson[],
  level: number | null,
  requirements: readonly HoursRequirement[] = DEFAULT_HOURS_REQUIREMENTS,
  extracurricular: readonly ExtracurricularActivity[] = [],
): HoursProgress[] {
  return requirements.map((req) => {
    const tagged = lessons.filter((l) => l.tags.includes(req.tag));
    // Outside the timetable counts only where not only curricular hours do (orientation, I–II).
    const extracurricularMinutes =
      level !== null && req.curricularLevels.includes(level)
        ? 0
        : extracurricular.filter((a) => a.tag === req.tag).reduce((sum, a) => sum + a.minutes, 0);
    const doneMinutes =
      tagged.reduce((sum, l) => sum + l.durationMinutes, 0) + extracurricularMinutes;
    const byTeacher = new Map<string, number>();
    for (const l of tagged)
      for (const teacherId of new Set(l.signers))
        byTeacher.set(teacherId, (byTeacher.get(teacherId) ?? 0) + l.durationMinutes);
    const requiredMinutes = level === null ? null : (req.minutesByLevel[level] ?? null);
    return {
      tag: req.tag,
      requiredMinutes,
      doneMinutes,
      remainingMinutes:
        requiredMinutes === null ? null : Math.max(0, requiredMinutes - doneMinutes),
      curricularOnly: level !== null && req.curricularLevels.includes(level),
      extracurricularMinutes,
      byTeacher: [...byTeacher.entries()]
        .map(([teacherId, minutes]) => ({ teacherId, minutes }))
        .sort((a, b) => b.minutes - a.minutes || a.teacherId.localeCompare(b.teacherId)),
    };
  });
}

/** PCTO hours are recorded in hours with up to two decimals; stored as whole minutes. */
export function hoursToMinutes(hours: number): number | null {
  if (!Number.isFinite(hours) || hours <= 0) return null;
  const minutes = Math.round(hours * 60);
  return minutes > 0 ? minutes : null;
}

/** Total PCTO minutes of a student. */
export function pctoTotalMinutes(activities: readonly { minutes: number }[]): number {
  return activities.reduce((sum, a) => sum + a.minutes, 0);
}

/** The kinds of upper-secondary school, for the PCTO minimum (L. 145/2018, art. 1, c. 784). */
export const PCTO_TRACKS = ['liceo', 'tecnico', 'professionale'] as const;
export type PctoTrack = (typeof PCTO_TRACKS)[number];

/**
 * Minimum PCTO hours over the last three years: 90 in licei, 150 in istituti tecnici, 210 in
 * istituti professionali (L. 145/2018, art. 1, c. 784; «Da verificare» in docs/decisions.md). A
 * parameter: a school passes its own figures.
 */
export const DEFAULT_PCTO_MINIMUM_HOURS: Readonly<Record<PctoTrack, number>> = {
  liceo: 90,
  tecnico: 150,
  professionale: 210,
};

/** The PCTO minutes a student of a track must reach; `null` when the track is not known. */
export function pctoRequiredMinutes(
  track: PctoTrack | null,
  minimumHours: Readonly<Record<PctoTrack, number>> = DEFAULT_PCTO_MINIMUM_HOURS,
): number | null {
  return track === null ? null : minimumHours[track] * 60;
}
