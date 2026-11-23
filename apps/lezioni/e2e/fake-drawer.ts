import { canonicalJson, fromFile, type LessonDeck, mergeDecks } from '@registro/lesson-deck';

/**
 * The teacher's drawer of the register (TOOL-48) in memory, for the tests of «Lezioni» inside the
 * register (LEZ-7): the routes and answers of `apps/api/src/drawer` for the genre `lesson_deck` (LEZ-6),
 * with versions only added, the same content as the latest making no version, a save on an older
 * version merged slide by slide with `mergeDecks` (as the API does) or refused with 409
 * `drawer_version_conflict`, the copy and the withdrawal with a reason. Used by the unit tests
 * (src/drawer/drawer.test.ts) and by the end-to-end test (e2e/inside.e2e.ts). Invented data only.
 */
export interface FakeDeckItem {
  id: string;
  title: string;
  folder: string | null;
  withdrawn: { reason: string } | null;
  versions: { content: Record<string, unknown>; at: string }[];
}

export interface FakeAnswer {
  status: number;
  body: unknown;
}

const error = (status: number, code: string, message: string): FakeAnswer => ({
  status,
  body: { error: { code, message } },
});

/** As the API stores a version: read like a file, without where it came from. */
function stored(content: unknown): Record<string, unknown> | null {
  const read = fromFile(content);
  if (!read.ok) return null;
  const { deckId: _id, basedOn: _version, ...deck } = read.deck;
  return deck as unknown as Record<string, unknown>;
}

const deckOf = (content: Record<string, unknown>) => content as unknown as LessonDeck;
const sameContent = (a: Record<string, unknown>, b: Record<string, unknown> | undefined) =>
  b !== undefined && canonicalJson(deckOf(a)) === canonicalJson(deckOf(b));

export class FakeDecks {
  items: FakeDeckItem[] = [];
  /** Every save the tool sent: method and path. */
  calls: string[] = [];
  private next = 1;
  private clock = Date.parse('2026-11-23T08:00:00.000Z');

  private id(prefix: string): string {
    return `${prefix}_${String(this.next++).padStart(20, '0')}`;
  }

  private now(): string {
    this.clock += 60_000;
    return new Date(this.clock).toISOString();
  }

  /** A presentation already in the drawer. */
  add(title: string, deck: LessonDeck, folder: string | null = null): FakeDeckItem {
    const item: FakeDeckItem = {
      id: this.id('dwi'),
      title,
      folder,
      withdrawn: null,
      versions: [{ content: stored(deck) ?? {}, at: this.now() }],
    };
    this.items.push(item);
    return item;
  }

  /** A version saved elsewhere meanwhile (another tab, an agent's file). */
  saveElsewhere(id: string, deck: LessonDeck): void {
    this.items
      .find((i) => i.id === id)
      ?.versions.push({ content: stored(deck) ?? {}, at: this.now() });
  }

  latest(id: string): LessonDeck {
    const item = this.items.find((i) => i.id === id);
    return deckOf(item?.versions.at(-1)?.content ?? {});
  }

  private summary(i: FakeDeckItem) {
    const last = i.versions.at(-1);
    return {
      id: i.id,
      genre: 'lesson_deck',
      title: i.title,
      folder: i.folder,
      classGroupId: null,
      classLevel: null,
      topics: [],
      isTemplate: false,
      latestVersion: i.versions.length,
      partCount: Array.isArray(last?.content.slides) ? last.content.slides.length : 0,
      createdAt: i.versions[0]?.at ?? '',
      updatedAt: last?.at ?? '',
      withdrawal: i.withdrawn
        ? {
            cancelledAt: '2026-11-23T10:00:00.000Z',
            cancelledBy: 'usr_1',
            reason: i.withdrawn.reason,
          }
        : null,
    };
  }

  private saved(item: FakeDeckItem, same: boolean, mergedWith: number | null = null) {
    return {
      id: item.id,
      versionId: `dwv_${String(item.versions.length).padStart(20, '0')}`,
      version: item.versions.length,
      sha256: 'f'.repeat(64),
      sameAsPrevious: same,
      identicalTo: null,
      mergedWith,
    };
  }

  /** One call of the API: method, path without the address, query and JSON body. */
  answer(
    method: string,
    path: string,
    query: Record<string, string> = {},
    body: Record<string, unknown> = {},
  ): FakeAnswer | null {
    if (!path.startsWith('/drawer/items')) return null;
    if (method === 'POST') this.calls.push(`${method} ${path}`);
    const [id, action, n] = path.split('/').slice(3);
    if (!id) {
      if (method === 'GET') {
        const items = [...this.items]
          .filter((i) => (query.withdrawn === 'true' ? i.withdrawn : !i.withdrawn))
          .sort((a, b) => (b.versions.at(-1)?.at ?? '').localeCompare(a.versions.at(-1)?.at ?? ''));
        return {
          status: 200,
          body: {
            items: items.map((i) => this.summary(i)),
            total: items.length,
            page: 1,
            pageSize: 100,
          },
        };
      }
      const content = stored(body.content);
      if (body.genre !== 'lesson_deck' || !content)
        return error(
          400,
          'drawer_content_invalid',
          'Il contenuto non è un file valido di questo genere.',
        );
      const item: FakeDeckItem = {
        id: this.id('dwi'),
        title: String(body.title),
        folder: null,
        withdrawn: null,
        versions: [{ content, at: this.now() }],
      };
      this.items.push(item);
      return { status: 201, body: this.saved(item, false) };
    }
    const item = this.items.find((i) => i.id === id);
    if (!item) return error(404, 'drawer_item_not_found', 'Non c’è.');
    if (method === 'GET' && action === 'versions') {
      const version = n === 'latest' ? item.versions.length : Number(n);
      const v = item.versions[version - 1];
      if (!v) return error(404, 'drawer_version_not_found', 'Questa versione non c’è.');
      return {
        status: 200,
        body: { itemId: id, version, contentVersion: 1, createdAt: v.at, content: v.content },
      };
    }
    if (method !== 'POST') return error(404, 'not_found', 'Non c’è.');
    if (action === 'versions') {
      if (item.withdrawn) return error(422, 'drawer_item_withdrawn', 'L’elemento è ritirato.');
      const content = stored(body.content);
      if (!content)
        return error(
          400,
          'drawer_content_invalid',
          'Il contenuto non è un file valido di questo genere.',
        );
      const latest = item.versions.length;
      const basedOn = Number(body.basedOn);
      let next = content;
      let mergedWith: number | null = null;
      if (basedOn !== latest) {
        const base = item.versions[basedOn - 1]?.content ?? {};
        const theirs = item.versions[latest - 1]?.content ?? {};
        const merged = mergeDecks(deckOf(base), deckOf(content), deckOf(theirs));
        if (merged.conflicts.length > 0)
          return error(
            409,
            'drawer_version_conflict',
            `Nel frattempo è stata salvata la versione ${latest} e alcune modifiche toccano gli stessi campi: scegli quale tenere.`,
          );
        next = stored(merged.deck) ?? content;
        mergedWith = latest;
      }
      if (sameContent(next, item.versions.at(-1)?.content))
        return { status: 201, body: this.saved(item, true) };
      item.versions.push({ content: next, at: this.now() });
      return { status: 201, body: this.saved(item, false, mergedWith) };
    }
    if (action === 'describe') {
      if (typeof body.title === 'string') item.title = body.title;
      return { status: 201, body: { id } };
    }
    if (action === 'duplicate') {
      const copy: FakeDeckItem = {
        id: this.id('dwi'),
        title: typeof body.title === 'string' ? body.title : item.title,
        folder: item.folder,
        withdrawn: null,
        versions: [{ content: item.versions.at(-1)?.content ?? {}, at: this.now() }],
      };
      this.items.push(copy);
      return { status: 201, body: this.saved(copy, false) };
    }
    if (action === 'withdraw') {
      item.withdrawn = { reason: String(body.reason) };
      return { status: 201, body: { id } };
    }
    return error(404, 'not_found', 'Non c’è.');
  }
}
