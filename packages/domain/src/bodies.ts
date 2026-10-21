import type { BodyMemberRole } from './vocabulary';

/**
 * Collegial bodies: convocations with notice, attendance, minutes; the elected representatives
 * (results only: no online voting).
 */

/** Days of notice for a convocation: a rule of the school's regulations, a parameter. */
export const DEFAULT_CONVOCATION_NOTICE_DAYS = 5;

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

export interface MinutesInput {
  bodyName: string;
  scheduledAt: string;
  place: string;
  present: readonly string[];
  absent: readonly string[];
  agenda: readonly string[];
  /** The deliberations recorded on an item (1-based position), already worded. */
  deliberations?: readonly { position: number; line: string }[];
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
      ...(input.deliberations ?? []).filter((d) => d.position === i + 1).map((d) => d.line),
      '',
    ]),
  ].join('\n');
}
