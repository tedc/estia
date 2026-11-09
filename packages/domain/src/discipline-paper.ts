import { checkAppeal, DEFAULT_APPEAL_DAYS } from './discipline';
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
 * Disciplinary measures and notes between paper and register (HYB-8, on the blocks of HYB-1). The
 * school decides, for each step, whether it is taken in the register, on paper, or both:
 * - `measureNotice`: the family takes notice of a measure (in the register, with date and time;
 *   on paper, the letter with the receipt signed by a guardian, recorded by the office);
 * - `appeal`: an appeal to the organo di garanzia (filed in the register by the family; on paper
 *   or by PEC, recorded by the office with the day it was presented);
 * - `noteAcknowledgement`: the «visto» of a note (in the register by the family; signed on the
 *   diary, marked by the teacher), for the notes `noteAcknowledgementScope` says.
 */
export interface DisciplinePaperPolicy {
  measureNotice: ActChannel;
  appeal: ActChannel;
  noteAcknowledgement: ActChannel;
  noteAcknowledgementScope: NoteAcknowledgementScope;
}

/**
 * Which notes ask the family for a «visto»: none, the notes counting as disciplinary, or every
 * note the family sees. Values may be added, never renamed.
 */
export const NOTE_ACKNOWLEDGEMENT_SCOPES = ['none', 'disciplinary', 'all'] as const;
export type NoteAcknowledgementScope = (typeof NOTE_ACKNOWLEDGEMENT_SCOPES)[number];

/**
 * How an appeal reached the school: filed in the register by the family, handed in on paper at
 * the office, or sent by PEC (both recorded by the office). Values may be added, never renamed.
 */
export const APPEAL_VIAS = ['register', 'paper', 'pec'] as const;
export type AppealVia = (typeof APPEAL_VIAS)[number];

/** A stored scope the register no longer knows reads as the disciplinary notes. */
export function noteAcknowledgementScopeOf(stored: string): NoteAcknowledgementScope {
  return (NOTE_ACKNOWLEDGEMENT_SCOPES as readonly string[]).includes(stored)
    ? (stored as NoteAcknowledgementScope)
    : 'disciplinary';
}

/**
 * The starting choice: every step both in the register and on paper (either one counts); the
 * «visto» asked for the disciplinary notes, the ones a school usually has signed on the diary.
 */
export const DEFAULT_DISCIPLINE_PAPER_POLICY: Readonly<DisciplinePaperPolicy> = {
  measureNotice: 'both',
  appeal: 'both',
  noteAcknowledgement: 'both',
  noteAcknowledgementScope: 'disciplinary',
};

/** Where the family's notice of a measure stands: the first notice in the register, the receipt. */
export function measureNoticeProgress(
  trace: { firstViewAt: string | null; deliveredOn: string | null },
  policy: Pick<DisciplinePaperPolicy, 'measureNotice'>,
  cancelled = false,
): ActProgress {
  const progress = actProgress(
    { registerAt: trace.firstViewAt, paperAt: trace.deliveredOn },
    policy.measureNotice,
  );
  // A cancelled measure asks nothing any more; what was done stays shown.
  return cancelled ? { ...progress, askInRegister: false, signOnPaper: false } : progress;
}

/** Whether a note asks the family for a «visto» under the school's scope. */
export function noteAsksAcknowledgement(
  scope: NoteAcknowledgementScope,
  note: { countsAsDisciplinary: boolean; visibleToFamily: boolean; cancelled: boolean },
): boolean {
  if (note.cancelled || !note.visibleToFamily) return false;
  if (scope === 'all') return true;
  if (scope === 'disciplinary') return note.countsAsDisciplinary;
  return false;
}

/** Where the «visto» of a note stands for one student; a note that asks none asks nothing. */
export function noteAcknowledgementProgress(
  trace: { firstViewAt: string | null; paperAt: string | null },
  policy: Pick<DisciplinePaperPolicy, 'noteAcknowledgement'>,
  asked: boolean,
): ActProgress {
  const progress = actProgress(
    { registerAt: trace.firstViewAt, paperAt: trace.paperAt },
    policy.noteAcknowledgement,
  );
  return asked ? progress : { ...progress, askInRegister: false, signOnPaper: false };
}

export type RegisterStepCheck = { ok: true } | { ok: false; reason: 'register_not_used' };

/** Whether the register takes this step at all (the school may want only paper). */
export function checkRegisterStep(channel: ActChannel): RegisterStepCheck {
  return inRegister(channel) ? { ok: true } : { ok: false, reason: 'register_not_used' };
}

/**
 * Whether the office may record the receipt of a measure signed by a guardian: paper is taken,
 * the measure stands, the day of delivery is between the decision and today, no standing receipt.
 */
export function checkMeasureDelivery(
  policy: Pick<DisciplinePaperPolicy, 'measureNotice'>,
  state: {
    measureCancelled: boolean;
    marked: boolean;
    decidedOn: string;
    deliveredOn: string;
    today: string;
  },
): PaperRecordCheck<'measure_cancelled' | 'delivery_date'> {
  return checkPaperRecord(policy.measureNotice, {
    marked: state.marked,
    refusal: state.measureCancelled
      ? 'measure_cancelled'
      : state.deliveredOn < state.decidedOn || state.deliveredOn > state.today
        ? 'delivery_date'
        : null,
  });
}

export type PaperAppealRefusal =
  | 'paper_not_used'
  | 'measure_cancelled'
  | 'filed_date'
  | 'appeal_out_of_time'
  | 'appeal_standing';

/**
 * Whether the office may record an appeal that came on paper or by PEC: paper is taken, the
 * measure stands, the day it was presented is between the decision and today, no other appeal
 * stands, and it is in time: the term counts from the day it was presented, not from the day it
 * is recorded (`checkAppeal`).
 */
export function checkPaperAppeal(
  policy: Pick<DisciplinePaperPolicy, 'appeal'>,
  state: {
    measureCancelled: boolean;
    standingAppeal: boolean;
    decidedOn: string;
    filedOn: string;
    today: string;
  },
  days: number = DEFAULT_APPEAL_DAYS,
): { ok: true } | { ok: false; reason: PaperAppealRefusal } {
  if (!onPaper(policy.appeal)) return { ok: false, reason: 'paper_not_used' };
  if (state.measureCancelled) return { ok: false, reason: 'measure_cancelled' };
  if (state.filedOn < state.decidedOn || state.filedOn > state.today)
    return { ok: false, reason: 'filed_date' };
  if (state.standingAppeal) return { ok: false, reason: 'appeal_standing' };
  const term = checkAppeal(state.decidedOn, state.filedOn, days);
  return term.ok ? { ok: true } : term;
}
