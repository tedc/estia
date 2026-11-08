/**
 * The class register on paper (HYB-11): the hours signed on the day's sheet, and the roll call at
 * the assembly point of an evacuation. Built on the shared pieces of HYB-1 (`paper-or-register.ts`):
 * the school chooses where each step is taken, the office records a signed sheet with author and
 * date, cancelled with a reason; what is done in the register always wins.
 */
import {
  type ActChannel,
  type ActProgress,
  actProgress,
  checkPaperRecord,
  inRegister,
  onPaper,
  type PaperRecordCheck,
} from './paper-or-register';

/**
 * The school's choice for the class register on paper. `lessonSignature`: where the teacher signs
 * the hour (the register only, as before HYB-11; the day's sheet only; or both). `evacuationRollCall`:
 * who saves the roll call at the assembly point (the teacher from the phone, the office from the
 * ticked sheet, or both).
 */
export interface PaperRegisterPolicy {
  lessonSignature: ActChannel;
  evacuationRollCall: ActChannel;
}

export const DEFAULT_PAPER_REGISTER_POLICY: PaperRegisterPolicy = {
  lessonSignature: 'register',
  evacuationRollCall: 'both',
};

/** One hour of a class as the register knows it: signed in the register, recorded on paper. */
export interface HourTrace {
  /** The standing signature of the teacher in the register; null = none. */
  registerSignedAt: string | null;
  /** The standing «firmata sul foglio» recorded by the office; null = none. */
  paperSignedAt: string | null;
}

/**
 * Where an hour stands under the school's choice: signed in the register (always wins), on the
 * day's sheet (only where the school takes paper), or not yet; whether the register still asks the
 * teacher, whether the printed sheet still wants the signature.
 */
export function hourProgress(trace: HourTrace, channel: ActChannel): ActProgress {
  return actProgress({ registerAt: trace.registerSignedAt, paperAt: trace.paperSignedAt }, channel);
}

/** Whether an hour counts as signed for the dashboards (unsigned hours, office, statistics). */
export function hourCountsSigned(trace: HourTrace, channel: ActChannel): boolean {
  return hourProgress(trace, channel).where !== null;
}

export type LessonPaperRefusal = 'future_day';

/**
 * Whether the office may record «firmata sul foglio» for an hour: the school takes paper for the
 * signature, the day is not after today (a sheet is signed in class, then recorded), and there is no
 * standing record for that hour and teacher yet (a wrong one is cancelled first).
 */
export function checkLessonPaperSignature(
  channel: ActChannel,
  state: { date: string; today: string; marked: boolean },
): PaperRecordCheck<LessonPaperRefusal> {
  return checkPaperRecord<LessonPaperRefusal>(channel, {
    marked: state.marked,
    refusal: state.date > state.today ? 'future_day' : null,
  });
}

/** Where a roll call at the assembly point was saved: by the teacher, or from the ticked sheet. */
export const ROLL_CALL_SOURCES = ['register', 'paper'] as const;
export type RollCallSource = (typeof ROLL_CALL_SOURCES)[number];

/** Whether the school takes a roll call saved that way (the teacher's phone, the office's sheet). */
export function rollCallSourceAllowed(channel: ActChannel, source: RollCallSource): boolean {
  return source === 'register' ? inRegister(channel) : onPaper(channel);
}

export interface RollCall {
  /** Expected and at the assembly point. */
  present: string[];
  /** Expected and not at the assembly point: who must be looked for. */
  missing: string[];
  /** At the assembly point though not expected in the room (entered without being recorded). */
  extra: string[];
}

export type RollCallRefusal = 'not_enrolled' | 'nobody_expected';

/**
 * The roll call at the assembly point: who of the expected students is there, who is missing, and
 * who is there without being expected (still a student of the class). Answers a refusal for a
 * student not enrolled in the class that day, or when no one was expected.
 */
export function rollCallOf(
  expected: readonly string[],
  enrolled: readonly string[],
  ticked: readonly string[],
): { ok: true; rollCall: RollCall } | { ok: false; reason: RollCallRefusal } {
  if (expected.length === 0) return { ok: false, reason: 'nobody_expected' };
  const there = new Set(ticked);
  const known = new Set(enrolled);
  if ([...there].some((id) => !known.has(id))) return { ok: false, reason: 'not_enrolled' };
  const expectedSet = new Set(expected);
  return {
    ok: true,
    rollCall: {
      present: expected.filter((id) => there.has(id)),
      missing: expected.filter((id) => !there.has(id)),
      extra: [...there].filter((id) => !expectedSet.has(id)),
    },
  };
}

/** A standing roll call of the year, for the presidenza's summary. */
export interface RollCallEntry {
  classGroupId: string;
  date: string;
  /** Linked to an evacuation drill of the class (a class event); false: a real one or unlinked. */
  drill: boolean;
  missing: number;
}

export interface ClassDrillSummary {
  classGroupId: string;
  /** Roll calls of drills saved in the year. */
  drills: number;
  /** Roll calls not linked to a drill (a real evacuation, or a drill not annotated). */
  other: number;
  /** Roll calls with someone missing at the assembly point. */
  withMissing: number;
  /** The last day a roll call was saved; null = none. */
  lastOn: string | null;
}

/**
 * The summary of the year's evacuations by class, every class of the year even without a roll
 * call (the presidenza sees who has not done the drill), in the order of `classIds`.
 */
export function drillSummary(
  classIds: readonly string[],
  entries: readonly RollCallEntry[],
): ClassDrillSummary[] {
  return classIds.map((classGroupId) => {
    const own = entries.filter((e) => e.classGroupId === classGroupId);
    return {
      classGroupId,
      drills: own.filter((e) => e.drill).length,
      other: own.filter((e) => !e.drill).length,
      withMissing: own.filter((e) => e.missing > 0).length,
      lastOn: own.reduce<string | null>((last, e) => (last && last > e.date ? last : e.date), null),
    };
  });
}
