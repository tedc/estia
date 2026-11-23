import type { Client } from '@registro/client';
import { FILE_FORMAT, serializeDocument, wrapDocument } from '@registro/tool-kit';
import { type AssessmentWork, assessmentFile } from './work';

/**
 * The teacher's drawer in the register (TOOL-48), as «Verifica» uses it inside the register
 * (TOOL-49): the teacher's tests listed, opened, saved as new versions, duplicated, withdrawn,
 * given as the paper of an assessment. Only with the session: the teacher's own drawer, read by
 * nobody else. Alone the tool saves in the browser, to a file and to Drive, as before.
 */

/** A test of the drawer, as the list shows it. */
export interface DrawerPaper {
  id: string;
  title: string;
  folder: string | null;
  classGroupId: string | null;
  isTemplate: boolean;
  /** The latest version: the next save is based on it. */
  version: number;
  /** Exercises of the latest version. */
  exercises: number;
  updatedAt: string;
  /** Withdrawn with a reason (TOOL-48): out of the list, never deleted. Null or absent: in use. */
  withdrawal?: { reason: string; at: string } | null;
}

/** What the teacher says of a test, beside its content: saved without a new version. */
export interface PaperDescription {
  title: string;
  folder: string;
  classGroupId: string | null;
  isTemplate: boolean;
}

export interface SavedVersion {
  id: string;
  version: number;
  /** The same content as the latest version: no new version was made. */
  same: boolean;
}

/** A save refused because a newer version was saved meanwhile (409 `drawer_version_conflict`). */
export class VersionConflictError extends Error {
  constructor(message: string) {
    super(message || 'Nel frattempo è stata salvata una versione più nuova.');
    this.name = 'VersionConflictError';
  }
}

export interface DrawerGateway {
  /**
   * The teacher's tests not withdrawn, the most recent first; with `withdrawn`, only the
   * withdrawn ones, to find one again (it is never deleted).
   */
  papers(withdrawn?: boolean): Promise<DrawerPaper[]>;
  /** The latest version of a test, as a file of «Verifica» that comes back to its item. */
  open(id: string): Promise<{ text: string; version: number }>;
  create(description: PaperDescription, work: AssessmentWork): Promise<SavedVersion>;
  /** A new version on `basedOn`: `VersionConflictError` when a newer one was saved meanwhile. */
  save(id: string, basedOn: number, work: AssessmentWork): Promise<SavedVersion>;
  describe(id: string, description: Partial<PaperDescription>): Promise<void>;
  /** A copy with a new seed (row B and orders come out different), not a template. */
  duplicate(id: string, title?: string): Promise<SavedVersion>;
  withdraw(id: string, reason: string, givenAcknowledged: boolean): Promise<void>;
  /** A saved version becomes the paper of a planned assessment (PRV-1). */
  givePaper(id: string, version: number, assessmentId: string): Promise<void>;
  /** The classes of the school, for the filter and the description. */
  classes(): Promise<{ id: string; name: string }[]>;
}

/** Withdrawing a test given as an assessment's paper: the teacher says so first. */
export class GivenPaperError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GivenPaperError';
  }
}

type Answer<T> =
  | { ok: true; data: T }
  | { ok: false; status?: number; error: { code?: string; message: string } };

function dataOf<T>(answer: Answer<T>): T {
  if (answer.ok) return answer.data;
  if (answer.error.code === 'drawer_version_conflict')
    throw new VersionConflictError(answer.error.message);
  if (answer.error.code === 'drawer_item_given') throw new GivenPaperError(answer.error.message);
  throw new Error(answer.error.message || 'Il registro non ha risposto.');
}

/**
 * What a version keeps: the file of «Verifica» without the time of the save and without the
 * drawer item (the version is the item's), so the same work saved twice is the same version.
 */
export function storedContent(work: AssessmentWork): Record<string, unknown> {
  const { savedAt: _time, ...file } = wrapDocument(assessmentFile, { ...work, drawer: null });
  return file as unknown as Record<string, unknown>;
}

/**
 * The file of a version as the tool opens it: the work points back at its item and version, so
 * saving it again, or the file downloaded and opened later, makes the next version of the same
 * test.
 */
export function fileOfVersion(id: string, version: number, content: unknown): string {
  const file = (content && typeof content === 'object' ? content : {}) as Record<string, unknown>;
  const data = (file.data && typeof file.data === 'object' ? file.data : {}) as Record<
    string,
    unknown
  >;
  return serializeDocument({
    format: FILE_FORMAT,
    tool: typeof file.tool === 'string' ? file.tool : assessmentFile.tool,
    version: typeof file.version === 'number' ? file.version : assessmentFile.version,
    savedAt: typeof file.savedAt === 'string' ? file.savedAt : new Date().toISOString(),
    // An older file has no drawer field yet: migrated when opened, the tool sets it after.
    data:
      file.version === assessmentFile.version
        ? { ...data, drawer: { itemId: id, basedOn: version } }
        : data,
  });
}

/** The drawer through the register's own routes, with the teacher's session. */
export function sessionDrawer(client: Client): DrawerGateway {
  return {
    async papers(withdrawn = false) {
      const out: DrawerPaper[] = [];
      // The teacher's tests, a hundred at a time: a drawer has dozens, not thousands.
      for (let page = 1; page <= 20; page++) {
        const list = dataOf(
          await client.get('/drawer/items', {
            query: {
              genre: 'test_paper',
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
            classGroupId: item.classGroupId,
            isTemplate: item.isTemplate,
            version: item.latestVersion,
            exercises: item.partCount ?? 0,
            updatedAt: item.updatedAt,
            withdrawal: item.withdrawal
              ? { reason: item.withdrawal.reason, at: item.withdrawal.cancelledAt }
              : null,
          });
        if (page * list.pageSize >= list.total) break;
      }
      return out;
    },
    async open(id) {
      const v = dataOf(await client.get('/drawer/items/{id}/versions/latest', { path: { id } }));
      return { text: fileOfVersion(id, v.version, v.content), version: v.version };
    },
    async create(description, work) {
      const saved = dataOf(
        await client.post('/drawer/items', {
          body: {
            genre: 'test_paper',
            title: description.title,
            folder: description.folder,
            classGroupId: description.classGroupId,
            isTemplate: description.isTemplate,
            content: storedContent(work),
          },
        }),
      );
      return { id: saved.id, version: saved.version, same: false };
    },
    async save(id, basedOn, work) {
      const saved = dataOf(
        await client.post('/drawer/items/{id}/versions', {
          path: { id },
          body: { basedOn, content: storedContent(work) },
        }),
      );
      return { id, version: saved.version, same: saved.sameAsPrevious };
    },
    async describe(id, description) {
      dataOf(
        await client.post('/drawer/items/{id}/describe', {
          path: { id },
          body: {
            ...(description.title !== undefined ? { title: description.title } : {}),
            ...(description.folder !== undefined ? { folder: description.folder || null } : {}),
            ...(description.classGroupId !== undefined
              ? { classGroupId: description.classGroupId }
              : {}),
            ...(description.isTemplate !== undefined ? { isTemplate: description.isTemplate } : {}),
          },
        }),
      );
    },
    async duplicate(id, title) {
      const saved = dataOf(
        await client.post('/drawer/items/{id}/duplicate', {
          path: { id },
          body: title ? { title } : {},
        }),
      );
      return { id: saved.id, version: saved.version, same: false };
    },
    async withdraw(id, reason, givenAcknowledged) {
      dataOf(
        await client.post('/drawer/items/{id}/withdraw', {
          path: { id },
          body: { reason, givenPapersAcknowledged: givenAcknowledged },
        }),
      );
    },
    async givePaper(id, version, assessmentId) {
      dataOf(
        await client.post('/drawer/items/{id}/versions/{version}/assessment-paper', {
          path: { id, version },
          body: { assessmentId },
        }),
      );
    },
    async classes() {
      const rows = dataOf(await client.get('/classes'));
      return rows
        .map((c) => ({ id: c.id, name: c.name }))
        .sort((a, b) => a.name.localeCompare(b.name, 'it'));
    },
  };
}

export type SaveOutcome =
  | { kind: 'saved'; id: string; version: number; created: boolean; same: boolean }
  | { kind: 'conflict'; message: string };

/**
 * «Salva»: the first save makes the test in the drawer, the next ones a version on the one the
 * work was based on, and the description follows (title from the sheet, folder, class,
 * template). A newer version saved meanwhile is never written over: the teacher chooses.
 */
export async function saveWork(
  drawer: DrawerGateway,
  work: AssessmentWork,
  description: PaperDescription,
  known: PaperDescription | null,
): Promise<SaveOutcome> {
  if (!work.drawer) {
    const saved = await drawer.create(description, work);
    return { kind: 'saved', id: saved.id, version: saved.version, created: true, same: false };
  }
  const { itemId, basedOn } = work.drawer;
  let saved: SavedVersion;
  try {
    saved = await drawer.save(itemId, basedOn, work);
  } catch (e) {
    if (e instanceof VersionConflictError) return { kind: 'conflict', message: e.message };
    throw e;
  }
  const changed = changedFields(known, description);
  if (Object.keys(changed).length > 0) await drawer.describe(itemId, changed);
  return {
    kind: 'saved',
    id: itemId,
    version: saved.version,
    created: false,
    same: saved.same && Object.keys(changed).length === 0,
  };
}

function changedFields(
  known: PaperDescription | null,
  next: PaperDescription,
): Partial<PaperDescription> {
  if (!known) return next;
  const out: Partial<PaperDescription> = {};
  if (known.title !== next.title) out.title = next.title;
  if (known.folder !== next.folder) out.folder = next.folder;
  if (known.classGroupId !== next.classGroupId) out.classGroupId = next.classGroupId;
  if (known.isTemplate !== next.isTemplate) out.isTemplate = next.isTemplate;
  return out;
}

/** The title of a test in the drawer: the one on the sheet, or a plain one. */
export function titleOfWork(work: AssessmentWork): string {
  return work.paper.header.title.trim().slice(0, 200) || 'Verifica senza titolo';
}

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export interface PaperFilter {
  /** Words of the title or of the folder. */
  words: string;
  /** A folder and the ones under it; `-` without folder; empty: every folder. */
  folder: string;
  /** A class; `-` without class; empty: every class. */
  classGroupId: string;
}

/** The tests the list shows with the search and the filters, in the order they came. */
export function filterPapers(papers: readonly DrawerPaper[], f: PaperFilter): DrawerPaper[] {
  const words = plain(f.words.trim());
  return papers.filter(
    (p) =>
      (!words || plain(`${p.title} ${p.folder ?? ''}`).includes(words)) &&
      (f.folder === '' ||
        (f.folder === '-'
          ? !p.folder
          : p.folder === f.folder || (p.folder ?? '').startsWith(`${f.folder}/`))) &&
      (f.classGroupId === '' ||
        (f.classGroupId === '-' ? !p.classGroupId : p.classGroupId === f.classGroupId)),
  );
}

/** Every folder of the tests and the folders above them, in alphabetical order. */
export function foldersOf(papers: readonly DrawerPaper[]): string[] {
  const all = new Set<string>();
  for (const p of papers) {
    if (!p.folder) continue;
    const parts = p.folder.split('/');
    for (let i = 1; i <= parts.length; i++) all.add(parts.slice(0, i).join('/'));
  }
  return [...all].sort((a, b) => a.localeCompare(b, 'it'));
}

/**
 * The browser's copy is only a safety net inside the register: it says which work was last
 * saved in the drawer (a short fingerprint of it), so a copy left after a save is not taken
 * for changes still to save.
 */
export const SAVED_MARK_KEY = 'estia.assessment.register-saved';

export function markOf(work: AssessmentWork): string {
  const text = JSON.stringify(work);
  // FNV-1a, 32 bits: a marker of sameness, not a security check.
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${text.length}:${(h >>> 0).toString(16)}`;
}

/** The work has something on it: a title or an exercise. */
export function hasWork(work: AssessmentWork): boolean {
  return (
    work.paper.header.title.trim() !== '' ||
    work.paper.sections.some((s) => s.exercises.length > 0) ||
    work.corrections.length > 0
  );
}
