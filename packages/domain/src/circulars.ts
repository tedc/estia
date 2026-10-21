import { addDays } from './calendar';
import type { AdhesionChoice, AdhesionKind } from './vocabulary';

/**
 * Circulars (circolari): drafted by the office, signed and published by the principal, numbered
 * per school year at publication. They may ask for a presa visione by a date and for an adhesion
 * (a strike, a union assembly) with the choices the rule allows.
 */

/**
 * Days the staff have to declare whether they join a strike: «entro il quarto giorno
 * dall'invio» (Accordo 2 dicembre 2020 on essential services, art. 3 c. 4). A parameter, so a
 * school can follow a different agreement: see docs/decisions.md.
 */
export const DEFAULT_STRIKE_DECLARATION_DAYS = 4;

/** The answers a kind of adhesion admits. Only a strike has «non ho ancora deciso». */
export function adhesionChoices(kind: AdhesionKind): readonly AdhesionChoice[] {
  return kind === 'strike' ? ['join', 'not_join', 'undecided'] : ['join', 'not_join'];
}

/** The deadline of the answers: the one asked for, or the strike default from publication. */
export function adhesionDueOn(
  kind: AdhesionKind,
  publishedOn: string,
  requested: string | null,
  strikeDays: number = DEFAULT_STRIKE_DECLARATION_DAYS,
): string | null {
  if (requested) return requested;
  return kind === 'strike' ? addDays(publishedOn, strikeDays) : null;
}

export type DeadlineCheck = { ok: true } | { ok: false; reason: 'deadline_in_the_past' };

/** A deadline set when publishing is today or later. */
export function checkDeadlines(today: string, ...dueOn: (string | null)[]): DeadlineCheck {
  return dueOn.some((d) => d !== null && d < today)
    ? { ok: false, reason: 'deadline_in_the_past' }
    : { ok: true };
}

/** Past the deadline: the day after `dueOn`. */
export function isPastDue(dueOn: string | null, today: string): boolean {
  return dueOn !== null && today > dueOn;
}

export type AnswerCheck =
  | { ok: true }
  | { ok: false; reason: 'no_adhesion_requested' | 'choice_not_allowed' | 'adhesion_closed' };

/** Whether a recipient may answer now with this choice. */
export function checkAdhesionAnswer(
  request: { kind: AdhesionKind | null; dueOn: string | null },
  choice: AdhesionChoice,
  today: string,
): AnswerCheck {
  if (!request.kind) return { ok: false, reason: 'no_adhesion_requested' };
  if (!adhesionChoices(request.kind).includes(choice))
    return { ok: false, reason: 'choice_not_allowed' };
  if (isPastDue(request.dueOn, today)) return { ok: false, reason: 'adhesion_closed' };
  return { ok: true };
}

export interface AdhesionAnswer {
  userId: string;
  choice: AdhesionChoice;
  answeredAt: Date;
}

/** Each recipient's latest answer: an answer can be changed until the deadline, never erased. */
export function latestAnswers<T extends AdhesionAnswer>(answers: readonly T[]): Map<string, T> {
  const latest = new Map<string, T>();
  for (const a of answers) {
    const seen = latest.get(a.userId);
    if (!seen || a.answeredAt > seen.answeredAt) latest.set(a.userId, a);
  }
  return latest;
}

export interface AdhesionSummary {
  join: number;
  notJoin: number;
  undecided: number;
  noAnswer: number;
}

/** How many recipients answered what: the figure the principal needs to plan the services. */
export function adhesionSummary(
  recipientIds: readonly string[],
  answers: readonly AdhesionAnswer[],
): AdhesionSummary {
  const latest = latestAnswers(answers);
  const summary: AdhesionSummary = { join: 0, notJoin: 0, undecided: 0, noAnswer: 0 };
  for (const userId of recipientIds) {
    const choice = latest.get(userId)?.choice;
    if (choice === 'join') summary.join++;
    else if (choice === 'not_join') summary.notJoin++;
    else if (choice === 'undecided') summary.undecided++;
    else summary.noAnswer++;
  }
  return summary;
}

/**
 * Hours not guaranteed on a strike day, class by class: the timetable hours of the staff who
 * declared they join. Classes in order of appearance, hours sorted and without repeats.
 */
export function unguaranteedHours(
  hours: readonly { classGroupId: string; slot: number }[],
): { classGroupId: string; slots: number[] }[] {
  const byClass = new Map<string, Set<number>>();
  for (const h of hours) {
    const slots = byClass.get(h.classGroupId) ?? new Set<number>();
    slots.add(h.slot);
    byClass.set(h.classGroupId, slots);
  }
  return [...byClass.entries()].map(([classGroupId, slots]) => ({
    classGroupId,
    slots: [...slots].sort((a, b) => a - b),
  }));
}

/** The notice to the families of a class: which hours of the strike day are not guaranteed. */
export function strikeNoticeText(dateLabel: string, className: string, slots: readonly number[]) {
  const hours = slots.map((s) => `${s}ª`).join(', ');
  return (
    `Per lo sciopero del ${dateLabel}, nella classe ${className} non sono garantite le ore: ` +
    `${hours}. Le altre ore si svolgono regolarmente, salvo nuove comunicazioni.`
  );
}
