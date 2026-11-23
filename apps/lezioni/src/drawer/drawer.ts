import type { Client } from '@registro/client';
import {
  fromFile,
  type LessonDeck,
  type MergeChoice,
  type MergeConflict,
  mergeDecks,
} from '@registro/lesson-deck';

/**
 * The teacher's drawer in the register (TOOL-48) as «Lezioni» uses it inside the register (LEZ-7):
 * every presentation is an item of genre `lesson_deck`, listed, opened, saved as a new version,
 * duplicated, withdrawn with a reason. Only with the session: the teacher's own drawer, read by
 * nobody else. The deck in the page carries `deckId` and `basedOn` (LEZ-27): the item and the
 * version it started from, so a file downloaded and opened again comes back to its item.
 */

/** A presentation of the drawer, as the list shows it. */
export interface DrawerDeck {
  id: string;
  title: string;
  folder: string | null;
  /** The latest version: the next save is based on it. */
  version: number;
  slides: number;
  updatedAt: string;
  /** Withdrawn with a reason: out of the list, never deleted. */
  withdrawal: { reason: string; at: string } | null;
}

/** What the register said of a save. */
export interface DeckSaved {
  id: string;
  version: number;
  /** The same content as the latest version: no new version. */
  same: boolean;
  /** Saved on an older version and merged by the register with this newer one. */
  mergedWith: number | null;
}

/** A save refused because a newer version was saved meanwhile and the register did not merge. */
export class DeckConflictError extends Error {
  constructor(message: string) {
    super(message || 'Nel frattempo è stata salvata una versione più nuova.');
    this.name = 'DeckConflictError';
  }
}

export interface DeckGateway {
  /** The teacher's presentations not withdrawn, the most recent first; or only the withdrawn. */
  decks(withdrawn?: boolean): Promise<DrawerDeck[]>;
  /** A version (the latest by default), read as the tool reads a file, with its origin. */
  open(id: string, version?: number): Promise<LessonDeck>;
  create(title: string, deck: LessonDeck): Promise<DeckSaved>;
  /** A new version on `basedOn`: merged by the register, or `DeckConflictError`. */
  save(id: string, basedOn: number, deck: LessonDeck): Promise<DeckSaved>;
  /** The title of the item, without a new version. */
  rename(id: string, title: string): Promise<void>;
  duplicate(id: string, title: string): Promise<DeckSaved>;
  withdraw(id: string, reason: string): Promise<void>;
}

type Answer<T> =
  | { ok: true; data: T }
  | { ok: false; status?: number; error: { code?: string; message: string } };

const MESSAGES: Record<string, string> = {
  drawer_content_too_large:
    'La lezione è troppo grande per il registro (più di 1 MB): di solito è un’immagine presa dal computer. Mettila come indirizzo web o su Commons, oppure rimpiccioliscila.',
  drawer_item_withdrawn:
    'Questa lezione è stata ritirata (forse da un’altra scheda): scaricala per non perdere le modifiche, oppure riaprila dall’elenco.',
  drawer_teachers_only: 'Il cassetto del registro è dei docenti: qui la lezione resta nel browser.',
};

function dataOf<T>(answer: Answer<T>): T {
  if (answer.ok) return answer.data;
  if (answer.error.code === 'drawer_version_conflict')
    throw new DeckConflictError(answer.error.message);
  const message = (answer.error.code && MESSAGES[answer.error.code]) || answer.error.message;
  throw new Error(message || 'Il registro non ha risposto.');
}

/** What a version keeps: the presentation without where it came from. */
export function storedDeck(deck: LessonDeck): Record<string, unknown> {
  const { deckId: _id, basedOn: _version, ...content } = deck;
  return content as unknown as Record<string, unknown>;
}

/** The content of a version as the tool reads a file, pointing back at its item and version. */
export function deckOfVersion(id: string, version: number, content: unknown): LessonDeck {
  const read = fromFile(content);
  if (!read.ok) throw new Error(`La versione ${version} non si apre: ${read.error}`);
  return { ...read.deck, deckId: id, basedOn: version };
}

/** The title of a presentation in the drawer: its own, or a plain one. */
export function titleOfDeck(deck: LessonDeck): string {
  return deck.title.trim().slice(0, 200) || 'Lezione senza titolo';
}

/** The drawer through the register's own routes, with the teacher's session. */
export function sessionDecks(client: Client): DeckGateway {
  const saved = (s: {
    id: string;
    version: number;
    sameAsPrevious: boolean;
    mergedWith?: number | null;
  }): DeckSaved => ({
    id: s.id,
    version: s.version,
    same: s.sameAsPrevious,
    mergedWith: s.mergedWith ?? null,
  });
  return {
    async decks(withdrawn = false) {
      const out: DrawerDeck[] = [];
      // A drawer has dozens of lessons, not thousands: a hundred at a time.
      for (let page = 1; page <= 20; page++) {
        const list = dataOf(
          await client.get('/drawer/items', {
            query: {
              genre: 'lesson_deck',
              page,
              pageSize: 100,
              ...(withdrawn ? { withdrawn: 'true' as const } : {}),
            },
          }),
        );
        for (const item of list.items)
          out.push({
            id: item.id,
            title: item.title,
            folder: item.folder,
            version: item.latestVersion,
            slides: item.partCount ?? 0,
            updatedAt: item.updatedAt,
            withdrawal: item.withdrawal
              ? { reason: item.withdrawal.reason, at: item.withdrawal.cancelledAt }
              : null,
          });
        if (page * list.pageSize >= list.total) break;
      }
      return out;
    },
    async open(id, version) {
      const v = dataOf(
        version === undefined
          ? await client.get('/drawer/items/{id}/versions/latest', { path: { id } })
          : await client.get('/drawer/items/{id}/versions/{version}', { path: { id, version } }),
      );
      return deckOfVersion(id, v.version, v.content);
    },
    async create(title, deck) {
      return saved(
        dataOf(
          await client.post('/drawer/items', {
            body: { genre: 'lesson_deck', title, content: storedDeck(deck) },
          }),
        ),
      );
    },
    async save(id, basedOn, deck) {
      const answer = dataOf(
        await client.post('/drawer/items/{id}/versions', {
          path: { id },
          body: { basedOn, content: storedDeck(deck) },
        }),
      );
      return saved({ ...answer, id });
    },
    async rename(id, title) {
      dataOf(await client.post('/drawer/items/{id}/describe', { path: { id }, body: { title } }));
    },
    async duplicate(id, title) {
      return saved(
        dataOf(
          await client.post('/drawer/items/{id}/duplicate', { path: { id }, body: { title } }),
        ),
      );
    },
    async withdraw(id, reason) {
      dataOf(
        await client.post('/drawer/items/{id}/withdraw', {
          path: { id },
          body: { reason, givenPapersAcknowledged: false },
        }),
      );
    },
  };
}

/** A conflict to answer: the three versions, and what `mergeDecks` found in them. */
export interface PendingMerge {
  id: string;
  /** The version the page started from. */
  base: LessonDeck;
  /** What the page is saving. */
  mine: LessonDeck;
  /** The newest version in the register. */
  theirs: LessonDeck;
  conflicts: MergeConflict[];
}

export type SaveOutcome =
  | {
      kind: 'saved';
      /** The deck as the register now has it (merged when `mergedWith`), with its origin. */
      deck: LessonDeck;
      version: number;
      created: boolean;
      same: boolean;
      mergedWith: number | null;
    }
  | { kind: 'conflict'; pending: PendingMerge };

/**
 * «Salva» (LEZ-7 point 3): the first save makes the presentation in the drawer, the next ones a
 * version on the one the page started from. A newer version saved meanwhile is merged by the
 * register slide by slide; when the same field changed on both sides nothing is written and the
 * page gets the three versions to ask, field by field (`mergeDecks` of LEZ-4, the same rules the
 * register runs).
 */
export async function saveDeck(drawer: DeckGateway, deck: LessonDeck): Promise<SaveOutcome> {
  if (!deck.deckId || deck.basedOn === undefined) {
    const made = await drawer.create(titleOfDeck(deck), deck);
    return {
      kind: 'saved',
      deck: { ...deck, deckId: made.id, basedOn: made.version },
      version: made.version,
      created: true,
      same: false,
      mergedWith: null,
    };
  }
  const id = deck.deckId;
  try {
    const made = await drawer.save(id, deck.basedOn, deck);
    // Merged by the register: the page takes the merged version, so it shows what is saved.
    const now = made.mergedWith !== null ? await drawer.open(id, made.version) : deck;
    return {
      kind: 'saved',
      deck: { ...now, deckId: id, basedOn: made.version },
      version: made.version,
      created: false,
      same: made.same,
      mergedWith: made.mergedWith,
    };
  } catch (e) {
    if (!(e instanceof DeckConflictError)) throw e;
    const [base, theirs] = await Promise.all([drawer.open(id, deck.basedOn), drawer.open(id)]);
    const merge = mergeDecks(base, deck, theirs);
    return {
      kind: 'conflict',
      pending: { id, base, mine: deck, theirs, conflicts: merge.conflicts },
    };
  }
}

/**
 * The teacher answered the conflicts: the merge with those choices becomes the deck of the page,
 * based on the newest version, and is saved on it. If yet another version came meanwhile, the
 * outcome is a new conflict.
 */
export function resolvedDeck(
  pending: PendingMerge,
  choices: Record<string, MergeChoice>,
): LessonDeck {
  const merged = mergeDecks(pending.base, pending.mine, pending.theirs, choices).deck;
  return { ...merged, deckId: pending.id, basedOn: pending.theirs.basedOn ?? pending.base.basedOn };
}

/** The choice each conflict starts with: the safe one `mergeDecks` applies (keep the teacher's). */
export function initialChoices(conflicts: readonly MergeConflict[]): Record<string, MergeChoice> {
  return Object.fromEntries(conflicts.map((c) => [c.id, c.chosen]));
}

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** The presentations the list shows for the words searched (title or folder), in their order. */
export function filterDecks(decks: readonly DrawerDeck[], words: string): DrawerDeck[] {
  const w = plain(words.trim());
  return w ? decks.filter((d) => plain(`${d.title} ${d.folder ?? ''}`).includes(w)) : [...decks];
}

/**
 * The browser's copy is only a safety net inside the register: the fingerprint of the deck last
 * saved in the drawer, so a copy left after a save is not taken for changes still to save.
 */
export const SAVED_MARK_KEY = 'estia-lezioni:register-saved';

export function markOf(deck: LessonDeck): string {
  const text = JSON.stringify(deck);
  // FNV-1a, 32 bits: a marker of sameness, not a security check.
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${text.length}:${(h >>> 0).toString(16)}`;
}

/** The deck has something on it: a title or a slide. */
export function hasWork(deck: LessonDeck): boolean {
  return deck.title.trim() !== '' || deck.slides.length > 0;
}
