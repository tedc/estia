/**
 * Every school flow is hybrid, paper and register (HYB-1, the rule of 8/11): an act — a notice
 * taken, a signature, a consent, a justification — is done in the register by the person, or on
 * a paper sheet that the office then records in the register (who recorded it and when, cancelled
 * with a reason, never deleted). Each school decides, for each step of each flow, which forms it
 * uses: only the register, only paper, or both (either one counts). These are the pieces every
 * flow shares; SUB-7 (substitutions) was the first one and is built on them.
 */
export const ACT_CHANNELS = ['register', 'paper', 'both'] as const;
export type ActChannel = (typeof ACT_CHANNELS)[number];

/** Where an act was actually done. New places may be added, never renamed. */
export type ActWhere = 'register' | 'paper';

/** Whether the register takes this step (the person does it with their account). */
export const inRegister = (channel: ActChannel): boolean => channel !== 'paper';
/** Whether the paper sheet takes this step (the office records the signed sheet). */
export const onPaper = (channel: ActChannel): boolean => channel !== 'register';

/** Whether a printed sheet still needs the column for signatures: some step takes paper. */
export function paperInUse(channels: ActChannel | readonly ActChannel[]): boolean {
  return (typeof channels === 'string' ? [channels] : channels).some(onPaper);
}

/**
 * A stored value the register no longer knows reads as the fallback (by default both, the widest
 * choice), never breaks: values are added over time, never renamed.
 */
export function actChannelOf(stored: string, fallback: ActChannel = 'both'): ActChannel {
  return (ACT_CHANNELS as readonly string[]).includes(stored) ? (stored as ActChannel) : fallback;
}

/** What the register knows of one act: when it was done in the register, when recorded on paper. */
export interface ActTrace {
  /** Done by the person in the register (standing: not cancelled); null = not there. */
  registerAt: string | null;
  /** The standing record «firmato su carta» made by the office; null = none. */
  paperAt: string | null;
}

export interface ActProgress {
  /** Where the act is done; null = not yet. */
  where: ActWhere | null;
  /** When it was done there; null = not yet. */
  at: string | null;
  /** The register still asks the person to do it (a button, a reminder). */
  askInRegister: boolean;
  /** A printed sheet still wants the signature (else the row says where it was done). */
  signOnPaper: boolean;
}

/**
 * Where an act stands under the school's choice for its step. What was done is never hidden: an
 * act done in the register stays «nel registro» even if the school later uses only paper, and it
 * wins over a paper record. A paper record counts only where the school takes paper.
 */
export function actProgress(trace: ActTrace, channel: ActChannel = 'both'): ActProgress {
  const where: ActWhere | null = trace.registerAt
    ? 'register'
    : trace.paperAt && onPaper(channel)
      ? 'paper'
      : null;
  return {
    where,
    at: where === 'register' ? trace.registerAt : where === 'paper' ? trace.paperAt : null,
    askInRegister: inRegister(channel) && where === null,
    signOnPaper: onPaper(channel) && where === null,
  };
}

export type PaperRecordRefusal = 'paper_not_used' | 'already_marked';

export type PaperRecordCheck<R extends string = never> =
  | { ok: true }
  | { ok: false; reason: PaperRecordRefusal | R };

/**
 * Whether the office may record a signed paper sheet for an act: the school must take paper for
 * at least one of the steps, the act must not be closed (the flow says why, `refusal`), and
 * there must be no standing record already (a wrong one is cancelled with a reason first).
 */
export function checkPaperRecord<R extends string = never>(
  channels: ActChannel | readonly ActChannel[],
  state: { marked: boolean; refusal?: R | null },
): PaperRecordCheck<R> {
  if (!paperInUse(channels)) return { ok: false, reason: 'paper_not_used' };
  if (state.refusal) return { ok: false, reason: state.refusal };
  if (state.marked) return { ok: false, reason: 'already_marked' };
  return { ok: true };
}
