import type { NoteKind } from './vocabulary';

/**
 * A category of note the school defines (8/11, CONF-5): merit notes, missing homework or
 * materials, information only, … Each one keeps one of the stable kinds of the API (`baseKind`)
 * and says whether it counts as disciplinary for the risk of dropping out and for the notes a
 * disciplinary measure may cite. Nothing about it is fixed by the register.
 */
export interface NoteCategoryRule {
  baseKind: NoteKind;
  countsForRisk: boolean;
}

/**
 * Whether a note counts as disciplinary: what its category says, or, for a note without a
 * category (the school has none, or it was written before 8/11), its kind.
 */
export function countsAsDisciplinary(
  note: { kind: NoteKind },
  category: Pick<NoteCategoryRule, 'countsForRisk'> | null | undefined,
): boolean {
  return category ? category.countsForRisk : note.kind === 'disciplinary';
}

export type NoteKindResult =
  | { ok: true; kind: NoteKind }
  | { ok: false; reason: 'kind_required' | 'kind_mismatch' };

/**
 * The stable kind of a new note: the base kind of its category; with no category, the kind the
 * author chose. A kind that contradicts the category is refused, not silently replaced.
 */
export function noteKindOf(
  requested: NoteKind | undefined,
  category: Pick<NoteCategoryRule, 'baseKind'> | null | undefined,
): NoteKindResult {
  if (category) {
    if (requested && requested !== category.baseKind) return { ok: false, reason: 'kind_mismatch' };
    return { ok: true, kind: category.baseKind };
  }
  if (!requested) return { ok: false, reason: 'kind_required' };
  return { ok: true, kind: requested };
}
