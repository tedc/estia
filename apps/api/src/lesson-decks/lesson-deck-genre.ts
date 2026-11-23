import { createHash } from 'node:crypto';
import { LessonDeckSchema } from '@registro/contracts';
import {
  canonicalJson,
  type LessonDeck,
  type MergeConflict,
  mergeDecks,
} from '@registro/lesson-deck';
import type { DrawerGenreHooks } from '../drawer/genre-hooks';

/**
 * The hooks of the genre `lesson_deck` in the teacher's drawer (LEZ-6, plan
 * docs/plans/2026-11-21-lezioni.md §5): what is stored, its fingerprint, the merge of a save based on
 * an older version. The rules are those of `packages/lesson-deck` (LEZ-4), the same the tool runs in
 * the browser; the drawer (TOOL-48) calls them, and its tables, versions and codes stay its own.
 */

export type DeckObject = Record<string, unknown>;

/** A deck read as the contracts read it (defaults in, unknown keys out): a `LessonDeck`. */
function readDeck(content: DeckObject): LessonDeck {
  return LessonDeckSchema.parse(content) as LessonDeck;
}

/**
 * `deckId` and `basedOn` say where a file came from (the item and the version it was exported
 * from): they are not content. The version keeps the deck without them; the download puts them back.
 */
export function storedDeck(file: DeckObject): DeckObject {
  const { deckId: _deckId, basedOn: _basedOn, ...deck } = readDeck(file);
  return deck;
}

/** The text that is hashed: `canonicalJson` of LEZ-4. The browser hashes the same with WebCrypto. */
export function deckFingerprintText(file: DeckObject): string {
  return canonicalJson(readDeck(file));
}

/** The server's fingerprint (`node:crypto`): sha256 of the canonical form, in hex. */
export function lessonDeckFingerprint(file: DeckObject): string {
  return createHash('sha256').update(deckFingerprintText(file)).digest('hex');
}

/** A conflict as the 409 tells it: the field to choose, with its stable id and reason. */
export interface DeckConflict {
  id: string;
  slideId: string | null;
  field: string;
  reason: MergeConflict['reason'];
}

export type LessonDeckMerge =
  | { ok: true; deck: DeckObject }
  | { ok: false; conflicts: DeckConflict[] };

/**
 * A save based on `base` while `theirs` was saved meanwhile: merged slide by slide, or the
 * conflicts. The server never picks for the teacher: with a conflict nothing is saved, and the tool
 * asks (mine, the other, both in the Regia) and saves again on the latest version.
 */
export function mergeLessonDeck(
  base: DeckObject,
  mine: DeckObject,
  theirs: DeckObject,
): LessonDeckMerge {
  const result = mergeDecks(readDeck(base), readDeck(mine), readDeck(theirs));
  if (result.conflicts.length > 0)
    return {
      ok: false,
      conflicts: result.conflicts.map(({ id, slideId, field, reason }) => ({
        id,
        slideId,
        field,
        reason,
      })),
    };
  return { ok: true, deck: storedDeck(result.deck as unknown as DeckObject) };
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
