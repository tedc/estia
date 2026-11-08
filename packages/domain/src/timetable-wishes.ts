/**
 * The teachers' wishes (desiderata) for the timetable (ORA-5): whether the school takes them now,
 * which kinds and how many days a free day must be chosen among, all choices of the school; then,
 * on a generated draft, which wishes it met and, when not, why, in words a teacher reads.
 */

import { type Placement, type SolverInput, slotsOfDay } from './timetable-solver';

/** Kept in sync with packages/contracts (a test in apps/api checks it). */
export const WISH_KINDS = ['free_day', 'start_from', 'end_by'] as const;
export type WishKind = (typeof WISH_KINDS)[number];

/** What the school decides about the wishes of a year, with the timetable settings. */
export interface WishRules {
  acceptsWishes: boolean;
  /** Last day (included) the teachers write them, `YYYY-MM-DD`; null = no deadline. */
  deadline: string | null;
  /** The kinds of wish the school takes. */
  kinds: readonly WishKind[];
  /** A free day is chosen among at least this many days (1 = the teacher names the day). */
  minFreeDays: number;
}

/** The current behaviour, before ORA-5: every kind, no deadline, a free day among any days. */
export const DEFAULT_WISH_RULES: Omit<WishRules, 'acceptsWishes'> = {
  deadline: null,
  kinds: WISH_KINDS,
  minFreeDays: 1,
};

export type WishRulesProblem = 'no_kinds' | 'duplicate_kind' | 'bad_min_free_days';

/** The first problem of the school's rules in a week of `days` school days, or null. */
export function wishRulesProblem(r: WishRules, days: number): WishRulesProblem | null {
  if (new Set(r.kinds).size !== r.kinds.length) return 'duplicate_kind';
  if (r.acceptsWishes && r.kinds.length === 0) return 'no_kinds';
  if (!Number.isInteger(r.minFreeDays) || r.minFreeDays < 1 || r.minFreeDays > days)
    return 'bad_min_free_days';
  return null;
}

export type WishWindow = { open: true } | { open: false; reason: 'not_accepted' | 'closed' };

/** Whether a teacher may write their wishes today (`YYYY-MM-DD`, the school's day). */
export function wishWindow(
  r: Pick<WishRules, 'acceptsWishes' | 'deadline'>,
  today: string,
): WishWindow {
  if (!r.acceptsWishes) return { open: false, reason: 'not_accepted' };
  if (r.deadline !== null && today > r.deadline) return { open: false, reason: 'closed' };
  return { open: true };
}

export interface Wishes {
  freeDayAmong: number[];
  startFrom: number | null;
  endBy: number | null;
}

export type WishesProblem = 'kind_not_accepted' | 'too_few_free_days';

/** The first problem of a teacher's wishes against the school's rules, or null. */
export function wishesProblem(w: Wishes, r: WishRules): WishesProblem | null {
  const used: WishKind[] = [
    ...(w.freeDayAmong.length > 0 ? (['free_day'] as const) : []),
    ...(w.startFrom !== null ? (['start_from'] as const) : []),
    ...(w.endBy !== null ? (['end_by'] as const) : []),
  ];
  if (used.some((k) => !r.kinds.includes(k))) return 'kind_not_accepted';
  if (w.freeDayAmong.length > 0 && new Set(w.freeDayAmong).size < r.minFreeDays)
    return 'too_few_free_days';
  return null;
}

/** An hour of the teacher in a draft, with its class. */
export interface WishHour {
  day: number;
  slot: number;
  classId: string;
}

export type WishReason =
  /** The draft was generated without the wishes (the school did not take them then). */
  | { kind: 'not_considered' }
  /** The teacher's hours do not fit the week with this wish, whatever the generator does. */
  | { kind: 'too_many_hours'; hours: number; capacity: number }
  /** A free day: the teacher has lessons on every one of the days chosen. */
  | { kind: 'every_day_busy'; days: { day: number; hours: number }[] }
  /** Entry or exit: the hours of the teacher outside the wished part of the day. */
  | { kind: 'hours_outside'; hours: WishHour[] };

export interface WishOutcome {
  kind: WishKind;
  /** The days of a free day, or the hour of entry or exit. */
  days: number[];
  slot: number | null;
  met: boolean;
  /** Why it was not met; null when met. */
  reason: WishReason | null;
}

/** The wishes of a teacher in a draft, met or not, with the reason; empty without wishes. */
export function wishOutcomes(
  input: SolverInput,
  placements: readonly Placement[],
  teacherId: string,
): WishOutcome[] {
  const teacher = input.teachers.find((t) => t.id === teacherId);
  const w = teacher?.wishes;
  if (!teacher || !w) return [];
  const lessons = new Map(input.lessons.map((l) => [l.id, l]));
  const mine: WishHour[] = placements.flatMap((p) => {
    const l = lessons.get(p.lessonId);
    return l?.teacherIds.includes(teacherId)
      ? [{ day: p.day, slot: p.slot, classId: l.classId }]
      : [];
  });
  mine.sort((a, b) => a.day - b.day || a.slot - b.slot);
  const hours = input.lessons
    .filter((l) => l.teacherIds.includes(teacherId))
    .reduce((n, l) => n + l.hours, 0);
  const away = new Set((teacher.unavailable ?? []).map((u) => `${u.day}.${u.slot}`));
  // Hours a day the teacher could teach between two slots, within their daily maximum.
  const capacityOf = (day: number, from: number, to: number) => {
    let n = 0;
    for (let s = Math.max(1, from); s <= Math.min(slotsOfDay(input.week, day), to); s++)
      if (!away.has(`${day}.${s}`)) n++;
    return Math.min(n, teacher.maxPerDay ?? n);
  };
  const days = input.week.days;
  const outcomes: WishOutcome[] = [];
  const unmet = (o: Omit<WishOutcome, 'met' | 'reason'>, reason: WishReason): WishOutcome =>
    input.respectWishes
      ? { ...o, met: false, reason }
      : { ...o, met: false, reason: { kind: 'not_considered' } };

  const among = (w.freeDayAmong ?? []).filter((d) => days.includes(d));
  if (among.length > 0) {
    const busy = among.map((d) => ({ day: d, hours: mine.filter((h) => h.day === d).length }));
    const base = { kind: 'free_day' as const, days: among, slot: null };
    if (busy.some((b) => b.hours === 0)) outcomes.push({ ...base, met: true, reason: null });
    else {
      const capacity = Math.max(
        ...among.map((free) =>
          days.filter((d) => d !== free).reduce((n, d) => n + capacityOf(d, 1, 99), 0),
        ),
      );
      outcomes.push(
        unmet(
          base,
          capacity < hours
            ? { kind: 'too_many_hours', hours, capacity }
            : { kind: 'every_day_busy', days: busy },
        ),
      );
    }
  }
  const window = (kind: 'start_from' | 'end_by', slot: number | undefined) => {
    if (!slot) return;
    const outside = mine.filter((h) => (kind === 'start_from' ? h.slot < slot : h.slot > slot));
    const base = { kind, days: [], slot };
    if (outside.length === 0) {
      outcomes.push({ ...base, met: true, reason: null });
      return;
    }
    const capacity = days.reduce(
      (n, d) => n + (kind === 'start_from' ? capacityOf(d, slot, 99) : capacityOf(d, 1, slot)),
      0,
    );
    outcomes.push(
      unmet(
        base,
        capacity < hours
          ? { kind: 'too_many_hours', hours, capacity }
          : { kind: 'hours_outside', hours: outside },
      ),
    );
  };
  window('start_from', w.startFrom);
  window('end_by', w.endBy);
  return outcomes;
}

/** How many wishes a draft meets, over the teachers who wrote some. */
export interface WishTally {
  /** Teachers with at least one wish. */
  teachers: number;
  /** Wishes: a free day, an entry and an exit count one each. */
  total: number;
  met: number;
}

export function wishTally(input: SolverInput, placements: readonly Placement[]): WishTally {
  const tally: WishTally = { teachers: 0, total: 0, met: 0 };
  for (const t of input.teachers) {
    const outcomes = wishOutcomes(input, placements, t.id);
    if (outcomes.length === 0) continue;
    tally.teachers += 1;
    tally.total += outcomes.length;
    tally.met += outcomes.filter((o) => o.met).length;
  }
  return tally;
}

const DAY_NAMES = ['', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

const listOf = (items: string[], last: string) =>
  items.length <= 1
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]}`;

/** The wish in Italian: «Giorno libero fra lunedì e venerdì», «Ingresso dalla 2ª ora». */
export function describeWish(o: Pick<WishOutcome, 'kind' | 'days' | 'slot'>): string {
  switch (o.kind) {
    case 'free_day':
      return o.days.length === 1
        ? `Giorno libero il ${DAY_NAMES[o.days[0] ?? 0]}`
        : `Giorno libero fra ${listOf(
            o.days.map((d) => DAY_NAMES[d] ?? ''),
            'e',
          )}`;
    case 'start_from':
      return `Ingresso dalla ${o.slot}ª ora`;
    case 'end_by':
      return `Uscita entro la ${o.slot}ª ora`;
  }
}

/** Why a wish was not met, in Italian, for the teacher and the presidenza. */
export function describeWishReason(r: WishReason, names: { classOf(id: string): string }): string {
  switch (r.kind) {
    case 'not_considered':
      return 'La bozza è stata generata senza i desiderata.';
    case 'too_many_hours':
      return `Con ${r.hours} ore di lezione non c’è posto: così la settimana ne contiene al massimo ${r.capacity}.`;
    case 'every_day_busy':
      return `Le lezioni delle classi hanno occupato tutti i giorni scelti: ${listOf(
        r.days.map((d) => `${DAY_NAMES[d.day]} ${d.hours} ${d.hours === 1 ? 'ora' : 'ore'}`),
        'e',
      )}.`;
    case 'hours_outside': {
      const shown = r.hours
        .slice(0, 4)
        .map((h) => `${DAY_NAMES[h.day]} ${h.slot}ª ora in ${names.classOf(h.classId)}`);
      const more = r.hours.length > 4 ? ` e altre ${r.hours.length - 4}` : '';
      return `Le regole delle classi e degli altri docenti non hanno lasciato posto: ${shown.join(', ')}${more}.`;
    }
  }
}
