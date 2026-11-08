import { BODY_KINDS, type BodyKind, type BodyMemberRole } from './vocabulary';

/**
 * Collegial bodies: convocations with notice, attendance, minutes; the elected representatives
 * (results only: no online voting).
 */

/** Days of notice for a convocation: a rule of the school's regulations, a parameter. */
export const DEFAULT_CONVOCATION_NOTICE_DAYS = 5;

/**
 * The notice of the school's regulations: one for the whole school and, where the regulations
 * set another for a kind of body (the school council, a class council…), that one.
 */
export interface ConvocationNoticeRules {
  defaultDays: number;
  byKind: Partial<Record<BodyKind, number>>;
}

export const DEFAULT_CONVOCATION_NOTICE_RULES: ConvocationNoticeRules = {
  defaultDays: DEFAULT_CONVOCATION_NOTICE_DAYS,
  byKind: {},
};

/** The days of notice for convening a body of `kind`: its own, else the school's. */
export function noticeDaysFor(kind: BodyKind, rules: ConvocationNoticeRules): number {
  return rules.byKind[kind] ?? rules.defaultDays;
}

/**
 * The notices by kind as stored: kinds the register no longer knows and values out of range
 * (0 to 60 days) are dropped, so they fall back on the school's notice.
 */
export function knownNoticeByKind(stored: unknown): Partial<Record<BodyKind, number>> {
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  const result: Partial<Record<BodyKind, number>> = {};
  for (const kind of BODY_KINDS) {
    const days = (stored as Record<string, unknown>)[kind];
    if (typeof days === 'number' && Number.isInteger(days) && days >= 0 && days <= 60)
      result[kind] = days;
  }
  return result;
}

export type ConvocationCheck =
  | { ok: true }
  | { ok: false; reason: 'in_the_past' | 'notice_too_short' | 'agenda_required' };

/**
 * A meeting is convened in the future, with at least the days of notice (unless urgent, with a
 * reason), and with an agenda.
 */
export function checkConvocation(input: {
  now: Date;
  scheduledAt: Date;
  noticeDays: number;
  urgent: boolean;
  agendaItems: number;
}): ConvocationCheck {
  if (input.scheduledAt.getTime() <= input.now.getTime())
    return { ok: false, reason: 'in_the_past' };
  if (input.agendaItems === 0) return { ok: false, reason: 'agenda_required' };
  const days = (input.scheduledAt.getTime() - input.now.getTime()) / 86_400_000;
  if (!input.urgent && days < input.noticeDays) return { ok: false, reason: 'notice_too_short' };
  return { ok: true };
}

/** May chair or record a meeting of the body: its chair, or its secretary for the minutes. */
export function bodyRoleMay(
  role: BodyMemberRole | null,
  act: 'convene' | 'attendance' | 'minutes',
): boolean {
  if (role === 'chair') return true;
  return role === 'secretary' && (act === 'attendance' || act === 'minutes');
}

export interface Candidate {
  id: string;
  votes: number;
}

export type ElectionOutcome =
  | { ok: true; elected: string[] }
  | { ok: false; reason: 'tie_needs_draw'; tied: string[]; seatsLeft: number }
  | { ok: false; reason: 'draw_invalid' };

/**
 * The elected of a list: the most voted up to the seats. A tie across the last seat is broken
 * by a draw the school records (`drawn`); without it the outcome asks for one.
 */
export function electionOutcome(
  candidates: readonly Candidate[],
  seats: number,
  drawn: readonly string[] = [],
): ElectionOutcome {
  const voted = [...candidates].filter((c) => c.votes > 0).sort((a, b) => b.votes - a.votes);
  if (voted.length <= seats) return { ok: true, elected: voted.map((c) => c.id) };
  const boundary = (voted[seats - 1] as Candidate).votes;
  const sure = voted.filter((c) => c.votes > boundary).map((c) => c.id);
  const tied = voted.filter((c) => c.votes === boundary).map((c) => c.id);
  const seatsLeft = seats - sure.length;
  if (tied.length === seatsLeft) return { ok: true, elected: [...sure, ...tied] };
  if (drawn.length === 0) return { ok: false, reason: 'tie_needs_draw', tied, seatsLeft };
  if (drawn.length !== seatsLeft || drawn.some((d) => !tied.includes(d)))
    return { ok: false, reason: 'draw_invalid' };
  return { ok: true, elected: [...sure, ...drawn] };
}

/**
 * Whether a member was there for one item of the agenda: a member who leaves during the meeting
 * is absent from the item they left before onwards, one who arrives late is present from the
 * item they arrived at. The quorum and the votes of a deliberation count only them (DEL-2).
 */
export interface ItemAttendance {
  present: boolean | null;
  /** The position of the item the member left before, if they left. */
  leftBeforePosition: number | null;
  /** The position of the item the member arrived at, if they arrived late. */
  arrivedAtPosition: number | null;
}

export function presentAtItem(a: ItemAttendance, position: number): boolean {
  if (a.present !== true) return false;
  if (a.leftBeforePosition !== null && position >= a.leftBeforePosition) return false;
  if (a.arrivedAtPosition !== null && position < a.arrivedAtPosition) return false;
  return true;
}

/** How many members were there for an item: the present count of its deliberations. */
export function presentCountAtItem(attendance: readonly ItemAttendance[], position: number) {
  return attendance.filter((a) => presentAtItem(a, position)).length;
}

export type AttendanceMovementProblem =
  | 'movement_needs_present'
  | 'left_before_first_item'
  | 'arrived_at_first_item'
  | 'left_before_arriving';

/**
 * Why a movement during the meeting does not hold, or null: only a present member enters or
 * leaves; leaving before the first item is being absent, arriving at the first item is being
 * present; one who arrives late and leaves early leaves after the item they arrived at.
 */
export function attendanceMovementProblem(a: ItemAttendance): AttendanceMovementProblem | null {
  if (a.leftBeforePosition === null && a.arrivedAtPosition === null) return null;
  if (a.present !== true) return 'movement_needs_present';
  if (a.leftBeforePosition !== null && a.leftBeforePosition <= 1) return 'left_before_first_item';
  if (a.arrivedAtPosition !== null && a.arrivedAtPosition <= 1) return 'arrived_at_first_item';
  if (
    a.leftBeforePosition !== null &&
    a.arrivedAtPosition !== null &&
    a.leftBeforePosition <= a.arrivedAtPosition
  )
    return 'left_before_arriving';
  return null;
}

/** Who entered or left during the meeting, by item (1-based position), for the minutes. */
export interface MinutesMovement {
  name: string;
  position: number;
  kind: 'left' | 'arrived';
}

function movementLine(m: MinutesMovement): string {
  return m.kind === 'left'
    ? `${m.name} esce prima del punto ${m.position}.`
    : `${m.name} entra al punto ${m.position}.`;
}

export interface MinutesInput {
  bodyName: string;
  scheduledAt: string;
  place: string;
  present: readonly string[];
  absent: readonly string[];
  agenda: readonly string[];
  /** The deliberations recorded on an item (1-based position), already worded. */
  deliberations?: readonly { position: number; line: string }[];
  /** Who entered or left during the meeting, written at the start of the item. */
  movements?: readonly MinutesMovement[];
}

/** A first draft of the minutes from the convocation and the attendance. */
export function meetingMinutesDraft(input: MinutesInput): string {
  return [
    `Verbale della riunione: ${input.bodyName}.`,
    `Data e ora: ${input.scheduledAt}. Luogo: ${input.place}.`,
    '',
    `Presenti: ${input.present.join(', ') || 'nessuno'}.`,
    `Assenti: ${input.absent.join(', ') || 'nessuno'}.`,
    '',
    'Ordine del giorno:',
    ...input.agenda.map((item, i) => `${i + 1}. ${item}`),
    '',
    ...input.agenda.flatMap((item, i) => [
      `Punto ${i + 1}: ${item}`,
      '',
      ...(input.movements ?? []).filter((m) => m.position === i + 1).map(movementLine),
      ...(input.deliberations ?? []).filter((d) => d.position === i + 1).map((d) => d.line),
      '',
    ]),
  ].join('\n');
}

export interface MinutesAgendaItem {
  id: string;
  position: number;
  title: string;
}
export interface MinutesPoint {
  agendaItemId: string;
  text: string;
}

const POINT_HEADING = /^## (\d+)\. .*$/m;

/**
 * Minutes written point by point of the agenda, as the one text that is the act: «## 2.
 * Andamento didattico», then the text of the point, for every point with some text.
 */
export function minutesOfPoints(
  agenda: readonly MinutesAgendaItem[],
  points: readonly MinutesPoint[],
): string {
  const textOf = new Map(points.map((p) => [p.agendaItemId, p.text.trim()]));
  return [...agenda]
    .sort((a, b) => a.position - b.position)
    .filter((item) => textOf.get(item.id))
    .map((item) => `## ${item.position}. ${item.title}\n\n${textOf.get(item.id)}`)
    .join('\n\n');
}

/**
 * The points of minutes written with `minutesOfPoints`, or null for minutes written as one text
 * (a draft, another client): only a text that `minutesOfPoints` gives back exactly is split, so
 * nothing ends up under the wrong point.
 */
export function pointsOfMinutes(
  body: string,
  agenda: readonly MinutesAgendaItem[],
): MinutesPoint[] | null {
  const parts = body.split(POINT_HEADING);
  // parts = [before, position, text, position, text, …]
  if (parts.length < 3 || parts[0] !== '') return null;
  const points: MinutesPoint[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    const item = agenda.find((a) => a.position === Number(parts[i]));
    if (!item) return null;
    points.push({ agendaItemId: item.id, text: (parts[i + 1] ?? '').trim() });
  }
  return minutesOfPoints(agenda, points) === body ? points : null;
}
