import { createHash } from 'node:crypto';
import type { DrawerGenreHooks } from '../drawer/genre-hooks';
import { canonicalDeck, type DeckConflict, type DeckObject, mergeDecks } from './deck-merge';

/**
 * The hooks of the genre `lesson_deck` in the teacher's drawer (LEZ-6, plan
 * docs/plans/2026-11-21-lezioni.md §5): what is stored, its fingerprint, the merge of a save based on
 * an older version. The drawer (TOOL-48) calls them; the tables, versions and codes stay its own.
 */

/**
 * `deckId` and `basedOn` say where a file came from (the item and the version it was exported
 * from): they are not content. The version keeps the deck without them; the download puts them back.
 */
export function storedDeck(file: DeckObject): DeckObject {
  const { deckId: _deckId, basedOn: _basedOn, ...deck } = file;
  return deck;
}

/** The text that is hashed: the canonical form of LEZ-4, as JSON. The browser hashes the same. */
export function deckFingerprintText(file: DeckObject): string {
  return JSON.stringify(canonicalDeck(storedDeck(file)));
}

/** The server's fingerprint (`node:crypto`): sha256 of the canonical form, in hex. */
export function lessonDeckFingerprint(file: DeckObject): string {
  return createHash('sha256').update(deckFingerprintText(file)).digest('hex');
}

export type LessonDeckMerge =
  | { ok: true; deck: DeckObject }
  | { ok: false; conflicts: DeckConflict[] };

/** A save based on `base` while `theirs` was saved meanwhile: merged slide by slide, or conflicts. */
export function mergeLessonDeck(
  base: DeckObject,
  mine: DeckObject,
  theirs: DeckObject,
): LessonDeckMerge {
  const result = mergeDecks(storedDeck(base), storedDeck(mine), storedDeck(theirs));
  return result.conflicts.length > 0
    ? { ok: false, conflicts: result.conflicts }
    : { ok: true, deck: result.deck };
}

/** The hooks the drawer calls for `lesson_deck`. */
export const LESSON_DECK_HOOKS: DrawerGenreHooks = {
  store: storedDeck,
  fingerprint: lessonDeckFingerprint,
  contentVersion: (stored) => (typeof stored.format === 'number' ? stored.format : 1),
  merge(base, mine, theirs) {
    const result = mergeLessonDeck(base, mine, theirs);
    return result.ok ? { ok: true, content: result.deck } : result;
  },
};
