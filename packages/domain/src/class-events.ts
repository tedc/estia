import type { ClassEventKind, CommunicationScope } from './vocabulary';

/** An annotation of the class register for a day: what it needs to stand. */
export interface ClassEventDraft {
  kind: ClassEventKind;
  hasCommunication: boolean;
  fromSlot: number | null;
  toSlot: number | null;
  note: string | null;
}

export type ClassEventCheck =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'communication_required'
        | 'communication_not_allowed'
        | 'note_required'
        | 'invalid_slots';
    };

/**
 * A communication read in class names the communication, and only that kind does; `other` says
 * what happened; hours are both given or both absent (the whole day), in order, within 1–12; a
 * late entry or an early exit always has its hours.
 */
export function checkClassEvent(draft: ClassEventDraft): ClassEventCheck {
  if (draft.kind === 'communication_read' && !draft.hasCommunication)
    return { ok: false, reason: 'communication_required' };
  if (draft.kind !== 'communication_read' && draft.hasCommunication)
    return { ok: false, reason: 'communication_not_allowed' };
  if (draft.kind === 'other' && !draft.note?.trim()) return { ok: false, reason: 'note_required' };
  const { fromSlot, toSlot } = draft;
  if ((fromSlot === null) !== (toSlot === null)) return { ok: false, reason: 'invalid_slots' };
  // A late entry or an early exit is of some hours: a whole day away is an absence of the class.
  if ((draft.kind === 'late_entry' || draft.kind === 'early_exit') && fromSlot === null)
    return { ok: false, reason: 'invalid_slots' };
  if (
    fromSlot !== null &&
    toSlot !== null &&
    !(1 <= fromSlot && fromSlot <= toSlot && toSlot <= 12)
  )
    return { ok: false, reason: 'invalid_slots' };
  return { ok: true };
}

/**
 * A communication can be read in a class when it was addressed to that class, or to the whole
 * school. One addressed to named people is not for reading aloud in class.
 */
export function readableInClass(
  communication: {
    scope: CommunicationScope;
    classGroupId: string | null;
    withdrawn: boolean;
    /** The plesso of a campus communication. */
    campusId?: string | null;
  },
  classGroupId: string,
  /** The plesso of the class: a campus communication is read in the classes of that plesso. */
  classCampusId: string | null = null,
): boolean {
  if (communication.withdrawn) return false;
  if (communication.scope === 'school') return true;
  if (communication.scope === 'campus')
    return communication.campusId != null && communication.campusId === classCampusId;
  return communication.scope === 'class' && communication.classGroupId === classGroupId;
}
