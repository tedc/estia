/**
 * Messages between the school and a family (not in real time): a conversation is always about a
 * student and always has one member of staff; families never write to each other. The school
 * decides when one may write (right to disconnect).
 */

export interface MessagingWindow {
  /** ISO weekdays when writing is allowed. */
  weekdays: readonly number[];
  /** `HH:MM`, both inclusive. */
  from: string;
  to: string;
}

/** Monday to Friday, 8:00–19:00: a default to be confirmed by the school. */
export const DEFAULT_MESSAGING_WINDOW: MessagingWindow = {
  weekdays: [1, 2, 3, 4, 5],
  from: '08:00',
  to: '19:00',
};

/** Whether a message may be sent at `clock` (`HH:MM`) on `weekday`. */
export function withinMessagingWindow(
  window: MessagingWindow,
  weekday: number,
  clock: string,
): boolean {
  return window.weekdays.includes(weekday) && clock >= window.from && clock <= window.to;
}

export type ConversationSide = 'staff' | 'family';

export interface StartDraft {
  starter: ConversationSide;
  /** The member of staff of the conversation teaches the student's class, or is administration. */
  staffConcerned: boolean;
  /** The family member is a guardian with access, or the student of age. */
  familyConcerned: boolean;
}

export type StartCheck =
  | { ok: true }
  | { ok: false; reason: 'staff_not_concerned' | 'family_not_concerned' };

/** Both sides must concern the student: the staff by their class, the family by guardianship. */
export function checkConversationStart(draft: StartDraft): StartCheck {
  if (!draft.staffConcerned) return { ok: false, reason: 'staff_not_concerned' };
  if (!draft.familyConcerned) return { ok: false, reason: 'family_not_concerned' };
  return { ok: true };
}
