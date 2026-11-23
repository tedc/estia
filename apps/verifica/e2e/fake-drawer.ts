/**
 * The teacher's drawer of the register (TOOL-48) in memory, for the tests of «Verifica» inside the
 * register (TOOL-49): the same routes and answers as `apps/api/src/drawer`, with versions only
 * added, the 409 `drawer_version_conflict` of a save on an old version, the copy with a new seed,
 * the withdrawal with a reason and the paper given to an assessment. Used by the unit tests
 * (src/tool.test.tsx) and by the end-to-end test (e2e/fake-register.ts). Invented data only.
 */
export interface FakeItem {
  id: string;
  title: string;
  folder: string | null;
  classGroupId: string | null;
  isTemplate: boolean;
  withdrawn: { reason: string } | null;
  versions: { content: Record<string, unknown>; at: string }[];
  given: { version: number; assessmentId: string }[];
}

export interface FakeAnswer {
  status: number;
  body: unknown;
}

const error = (status: number, code: string, message: string): FakeAnswer => ({
  status,
  body: { error: { code, message } },
});

function exercisesOf(content: Record<string, unknown>): number {
  const data = content.data as { paper?: { sections?: { exercises?: unknown[] }[] } } | undefined;
  return (data?.paper?.sections ?? []).reduce((n, s) => n + (s.exercises?.length ?? 0), 0);
}

export class FakeDrawer {
  items: FakeItem[] = [];
  private next = 1;
  private clock = Date.parse('2026-11-22T08:00:00.000Z');

  private id(prefix: string): string {
    return `${prefix}_${String(this.next++).padStart(20, '0')}`;
  }

  private now(): string {
    this.clock += 60_000;
    return new Date(this.clock).toISOString();
  }

  /** A test already in the drawer, as another save (or another computer) left it. */
  add(item: Partial<FakeItem> & { title: string; content: Record<string, unknown> }): FakeItem {
    const { content, ...rest } = item;
    const added: FakeItem = {
      id: this.id('dwi'),
      folder: null,
      classGroupId: null,
      isTemplate: false,
      withdrawn: null,
      given: [],
      ...rest,
      versions: [{ content, at: this.now() }],
    };
    this.items.push(added);
    return added;
  }

  /** A version saved elsewhere meanwhile (another tab): the next save here is a conflict. */
  saveElsewhere(id: string, content: Record<string, unknown>): void {
    this.items.find((i) => i.id === id)?.versions.push({ content, at: this.now() });
  }

  private summary(i: FakeItem) {
    const last = i.versions.at(-1);
    return {
      id: i.id,
      genre: 'test_paper',
      title: i.title,
      folder: i.folder,
      classGroupId: i.classGroupId,
      classLevel: null,
      topics: [],
      isTemplate: i.isTemplate,
      latestVersion: i.versions.length,
      partCount: last ? exercisesOf(last.content) : 0,
      createdAt: i.versions[0]?.at ?? '',
      updatedAt: last?.at ?? '',
      withdrawal: i.withdrawn
        ? {
            cancelledAt: '2026-11-22T10:00:00.000Z',
            cancelledBy: 'usr_1',
            reason: i.withdrawn.reason,
          }
        : null,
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
    const parts = path.split('/').slice(3);
    const [id, action, n, sub] = parts;
    if (!id) {
      if (method === 'GET') {
        const items = [...this.items]
          .filter((i) => (query.withdrawn === 'true' ? i.withdrawn : !i.withdrawn))
          .filter(() => !query.genre || query.genre === 'test_paper')
          .sort((a, b) => (b.versions.at(-1)?.at ?? '').localeCompare(a.versions.at(-1)?.at ?? ''));
        const page = Number(query.page ?? 1);
        const pageSize = Number(query.pageSize ?? 25);
        return {
          status: 200,
          body: {
            items: items.slice((page - 1) * pageSize, page * pageSize).map((i) => this.summary(i)),
            total: items.length,
            page,
            pageSize,
          },
        };
      }
      const item = this.add({
        title: String(body.title),
        folder: typeof body.folder === 'string' && body.folder ? body.folder : null,
        classGroupId: typeof body.classGroupId === 'string' ? body.classGroupId : null,
        isTemplate: body.isTemplate === true,
        content: body.content as Record<string, unknown>,
      });
      return { status: 201, body: this.saved(item, false) };
    }
    const item = this.items.find((i) => i.id === id);
    if (!item) return error(404, 'not_found', 'Non c’è.');
    if (method === 'GET' && !action) return { status: 200, body: this.summary(item) };
    if (method === 'GET' && action === 'versions') {
      const version = n === 'latest' ? item.versions.length : Number(n);
      const v = item.versions[version - 1];
      if (!v) return error(404, 'not_found', 'Questa versione non c’è.');
      return {
        status: 200,
        body: { itemId: id, version, contentVersion: 3, createdAt: v.at, content: v.content },
      };
    }
    if (method !== 'POST') return error(404, 'not_found', 'Non c’è.');
    if (action === 'versions' && n && sub === 'assessment-paper') {
      item.given.push({ version: Number(n), assessmentId: String(body.assessmentId) });
      return { status: 201, body: { id: 'att_1' } };
    }
    if (action === 'versions') {
      if (item.withdrawn) return error(422, 'drawer_item_withdrawn', 'L’elemento è ritirato.');
      const latest = item.versions.length;
      if (Number(body.basedOn) !== latest)
        return error(
          409,
          'drawer_version_conflict',
          `Nel frattempo è stata salvata la versione ${latest}: aprila e unisci le modifiche.`,
        );
      const content = body.content as Record<string, unknown>;
      if (JSON.stringify(content) === JSON.stringify(item.versions.at(-1)?.content))
        return { status: 201, body: this.saved(item, true) };
      item.versions.push({ content, at: this.now() });
      return { status: 201, body: this.saved(item, false) };
    }
    if (action === 'describe') {
      if (typeof body.title === 'string') item.title = body.title;
      if ('folder' in body) item.folder = (body.folder as string | null) || null;
      if ('classGroupId' in body) item.classGroupId = body.classGroupId as string | null;
      if (typeof body.isTemplate === 'boolean') item.isTemplate = body.isTemplate;
      return { status: 201, body: { id } };
    }
    if (action === 'duplicate') {
      const source = item.versions.at(-1)?.content ?? {};
      const data = source.data as { paper: Record<string, unknown> };
      const copy = this.add({
        title: typeof body.title === 'string' ? body.title : item.title,
        folder: item.folder,
        classGroupId: item.classGroupId,
        content: {
          ...source,
          data: {
            ...data,
            paper: { ...data.paper, seed: (Number(data.paper.seed) % 1000) + 4242 },
            corrections: [],
            drawer: null,
          },
        },
      });
      return { status: 201, body: this.saved(copy, false) };
    }
    if (action === 'withdraw') {
      if (item.given.length > 0 && body.givenPapersAcknowledged !== true)
        return error(
          422,
          'drawer_item_given',
          'Una versione è la prova di una verifica: confermalo per ritirarla.',
        );
      item.withdrawn = { reason: String(body.reason) };
      return { status: 201, body: { id } };
    }
    return error(404, 'not_found', 'Non c’è.');
  }

  private saved(item: FakeItem, same: boolean) {
    return {
      id: item.id,
      versionId: `dwv_${String(item.versions.length).padStart(20, '0')}`,
      version: item.versions.length,
      sha256: 'f'.repeat(64),
      sameAsPrevious: same,
      identicalTo: null,
      mergedWith: null,
    };
  }
}
