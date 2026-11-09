import { type AdhesionAnswer, adhesionChoices, latestAnswers } from './circulars';
import {
  type ActChannel,
  type ActProgress,
  actProgress,
  checkPaperRecord,
  inRegister,
  onPaper,
  type PaperRecordCheck,
} from './paper-or-register';
import type { AdhesionChoice, AdhesionKind } from './vocabulary';

/**
 * Circulars between paper and register (HYB-3): the presa visione of a circular and the adhesion
 * it asks for (a strike) are given in the register by the recipient, or on the paper sheet that
 * circulates in the staff room or sits at the front desk, which the office then records. Every
 * school decides, for each of the two steps, which forms it uses. Built on the shared pieces of
 * the hybrid flows (`paper-or-register.ts`, HYB-1). Plain communications (a teacher to the
 * families of a class) stay in the register: the choice is about numbered circulars.
 */
export interface CircularPaperPolicy {
  /** Where the presa visione of a circular is taken. */
  acknowledgement: ActChannel;
  /** Where the adhesion asked by a circular (a strike, an assembly) is declared. */
  adhesion: ActChannel;
}

/** Both, as the register works for whoever has not chosen: the register and the sheet count. */
export const DEFAULT_CIRCULAR_PAPER_POLICY: Readonly<CircularPaperPolicy> = {
  acknowledgement: 'both',
  adhesion: 'both',
};

/** What the register knows of one recipient's presa visione. */
export interface ReadTrace {
  /** Acknowledged by the recipient in the register. */
  readAt: string | null;
  /** The standing «firmato sul foglio» recorded by the office. */
  paperAt: string | null;
}

/**
 * Where a recipient's presa visione stands. A plain communication is register only, whatever the
 * school chose for circulars; a reading in the register wins over the sheet.
 */
export function readProgress(trace: ReadTrace, channel: ActChannel, circular = true): ActProgress {
  return actProgress(
    { registerAt: trace.readAt, paperAt: trace.paperAt },
    circular ? channel : 'register',
  );
}

export type RegisterReadRefusal = 'read_on_paper';

/** The recipient acknowledges in the register, unless the school takes a circular's only on paper. */
export function checkRegisterRead(
  channel: ActChannel,
  circular: boolean,
): { ok: true } | { ok: false; reason: RegisterReadRefusal } {
  return circular && !inRegister(channel) ? { ok: false, reason: 'read_on_paper' } : { ok: true };
}

export type PaperReadRefusal = 'not_a_circular' | 'communication_withdrawn' | 'already_read';

/**
 * Whether the office may record «firmato sul foglio» for one recipient: a numbered circular the
 * school takes on paper, not withdrawn; who already acknowledged in the register does not sign
 * (`already_read`), and a standing record is cancelled first (`already_marked`).
 */
export function checkPaperRead(
  channel: ActChannel,
  state: { circular: boolean; withdrawn: boolean; readInRegister: boolean; marked: boolean },
): PaperRecordCheck<PaperReadRefusal> {
  const refusal: PaperReadRefusal | null = !state.circular
    ? 'not_a_circular'
    : state.withdrawn
      ? 'communication_withdrawn'
      : state.readInRegister
        ? 'already_read'
        : null;
  return checkPaperRecord(channel, { marked: state.marked, refusal });
}

export type RegisterAdhesionRefusal = 'adhesion_on_paper';

/** The recipient declares in the register, unless the school collects adhesions only on paper. */
export function checkRegisterAdhesion(
  channel: ActChannel,
): { ok: true } | { ok: false; reason: RegisterAdhesionRefusal } {
  return inRegister(channel) ? { ok: true } : { ok: false, reason: 'adhesion_on_paper' };
}

export type PaperAdhesionRefusal =
  | 'paper_not_used'
  | 'not_a_circular'
  | 'communication_withdrawn'
  | 'no_adhesion_requested'
  | 'choice_not_allowed';

/**
 * Whether the office may record an adhesion collected on the sheet. Added like the register's,
 * never edited: the latest answer of each person counts. The deadline is not checked: the sheet
 * was signed before it, the office records it later (to verify with the school, see the notes).
 */
export function checkPaperAdhesion(
  channel: ActChannel,
  request: { circular: boolean; withdrawn: boolean; kind: AdhesionKind | null },
  choice: AdhesionChoice,
): { ok: true } | { ok: false; reason: PaperAdhesionRefusal } {
  if (!onPaper(channel)) return { ok: false, reason: 'paper_not_used' };
  if (!request.circular) return { ok: false, reason: 'not_a_circular' };
  if (request.withdrawn) return { ok: false, reason: 'communication_withdrawn' };
  if (!request.kind) return { ok: false, reason: 'no_adhesion_requested' };
  if (!adhesionChoices(request.kind).includes(choice))
    return { ok: false, reason: 'choice_not_allowed' };
  return { ok: true };
}

export interface ReadCounts {
  total: number;
  /** Acknowledged, in the register or on paper. */
  read: number;
  readInRegister: number;
  readOnPaper: number;
  unread: number;
}

/** How many acknowledged and where: the summary «hanno preso visione», right with the paper too. */
export function readCounts(progress: readonly Pick<ActProgress, 'where'>[]): ReadCounts {
  const readInRegister = progress.filter((p) => p.where === 'register').length;
  const readOnPaper = progress.filter((p) => p.where === 'paper').length;
  const read = progress.filter((p) => p.where !== null).length;
  return {
    total: progress.length,
    read,
    readInRegister,
    readOnPaper,
    unread: progress.length - read,
  };
}

/** Whom a reminder (sollecito) reaches: who has not acknowledged anywhere yet. */
export function toRemind<T extends { userId: string; progress: Pick<ActProgress, 'where'> }>(
  recipients: readonly T[],
): string[] {
  return recipients.filter((r) => r.progress.where === null).map((r) => r.userId);
}

export interface ChoiceCounts {
  join: number;
  notJoin: number;
  undecided: number;
}

/** An answer, with whether the office recorded it from the paper sheet. */
export interface ChanneledAnswer extends AdhesionAnswer {
  onPaper: boolean;
}

/** The latest answers of the recipients, counted by where they were given. */
export function adhesionsByChannel(
  recipientIds: readonly string[],
  answers: readonly ChanneledAnswer[],
): { register: ChoiceCounts; paper: ChoiceCounts } {
  const zero = (): ChoiceCounts => ({ join: 0, notJoin: 0, undecided: 0 });
  const result = { register: zero(), paper: zero() };
  const latest = latestAnswers(answers);
  for (const userId of recipientIds) {
    const answer = latest.get(userId);
    if (!answer) continue;
    const counts = answer.onPaper ? result.paper : result.register;
    if (answer.choice === 'join') counts.join++;
    else if (answer.choice === 'not_join') counts.notJoin++;
    else counts.undecided++;
  }
  return result;
}

export interface CircularSheetLayout {
  /** The «Firma» column for the presa visione: the school takes it on paper. */
  signature: boolean;
  /** The columns of the adhesion (for a strike: aderisco, non aderisco, non ho ancora deciso). */
  choices: AdhesionChoice[];
}

/**
 * The columns of the printed sheet of a circular: the signature where the presa visione is taken
 * on paper, the choices where the adhesion is. With the register only, the sheet is a plain list.
 */
export function circularSheetLayout(
  kind: AdhesionKind | null,
  policy: CircularPaperPolicy,
): CircularSheetLayout {
  return {
    signature: onPaper(policy.acknowledgement),
    choices: kind && onPaper(policy.adhesion) ? [...adhesionChoices(kind)] : [],
  };
}
