import { createHash, randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  type CreateDrawerItem,
  type DescribeDrawerItem,
  DRAWER_CONTENT_MAX_BYTES,
  DRAWER_CONTENT_SCHEMAS,
  type DrawerGenre,
  type DrawerItem,
  type DrawerItemList,
  type DrawerItemSummary,
  type DrawerListQuery,
  type DrawerSaved,
  type DrawerVersion,
  type DrawerVersionSummary,
  type DuplicateDrawerItem,
  type GiveDrawerPaper,
  type NewDrawerVersion,
  type WithdrawDrawerItem,
} from '@registro/contracts';
import {
  asDrawerOwner,
  attachments,
  classGroups,
  drawerGivenPapers,
  drawerItems,
  drawerVersions,
  type TenantTransaction,
} from '@registro/db';
import {
  ASSESSMENT_PAPER_TYPES,
  checkDrawerWithdrawal,
  checkNewDrawerVersion,
  checkUpload,
  drawerFingerprint,
  newId,
  normalizeDrawerFolder,
  normalizeDrawerTopics,
} from '@registro/domain';
import { and, asc, count, desc, eq, ilike, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { requireOwnerAccess } from '../attachments/owner-access';
import { hasCapability } from '../common/access';
import type { ActionRecord } from '../common/actions';
import { SchoolActions } from '../common/actions';
import { badRequest, conflict, forbidden, notFound, unprocessable } from '../common/api-errors';
import { APP_CONFIG, STORAGE, VIRUS_SCANNER } from '../common/tokens';
import type { AppConfig } from '../config';
import { LESSON_DECK_HOOKS } from '../lesson-decks/lesson-deck-genre';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import type { FileStorage } from '../storage/storage';
import type { VirusScanner } from '../storage/virus-scanner';
import type { DrawerGenreHooks } from './genre-hooks';

type ItemRow = typeof drawerItems.$inferSelect;
type VersionRow = typeof drawerVersions.$inferSelect;

/** The stable code of a save based on an old version (like the Drive of TOOL-17). */
export const DRAWER_VERSION_CONFLICT = 'drawer_version_conflict';

/**
 * The teacher's drawer (TOOL-48): the teacher's own work in the school (prove, lezioni, appunti,
 * mappe), with versions only added and a withdrawal with a reason. Every transaction names the
 * teacher (`asDrawerOwner`): the database itself shows only that teacher's items, so a colleague,
 * the presidenza, students and families never read a paper before it is given.
 */
@Injectable()
export class DrawerService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(STORAGE) private readonly storage: FileStorage,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(VIRUS_SCANNER) private readonly scanner: VirusScanner | null,
  ) {}

  list(ctx: SchoolContext, query: DrawerListQuery): Promise<DrawerItemList> {
    return this.read(ctx, async (tx) => {
      const filters = [
        query.withdrawn ? isNotNull(drawerItems.cancelledAt) : isNull(drawerItems.cancelledAt),
      ];
      if (query.q) filters.push(ilike(drawerItems.title, `%${escapeLike(query.q)}%`));
      if (query.genre) filters.push(eq(drawerItems.genre, query.genre));
      if (query.classGroupId) filters.push(eq(drawerItems.classGroupId, query.classGroupId));
      if (query.isTemplate !== undefined)
        filters.push(eq(drawerItems.isTemplate, query.isTemplate));
      if (query.folder !== undefined) {
        const folder = normalizeDrawerFolder(query.folder);
        if (folder.ok && folder.folder) {
          const under = `${escapeLike(folder.folder)}/%`;
          filters.push(
            or(
              eq(drawerItems.folder, folder.folder),
              sql`${drawerItems.folder} like ${under}`,
            ) as never,
          );
        } else filters.push(isNull(drawerItems.folder));
      }
      const where = and(...filters);
      const [total] = await tx.select({ n: count() }).from(drawerItems).where(where);
      const latest = tx
        .select({
          itemId: drawerVersions.itemId,
          version: sql<number>`max(${drawerVersions.version})`.as('latest_version'),
          savedAt: sql<Date>`max(${drawerVersions.createdAt})`.as('saved_at'),
        })
        .from(drawerVersions)
        .groupBy(drawerVersions.itemId)
        .as('latest');
      const rows = await tx
        .select({
          item: drawerItems,
          version: latest.version,
          savedAt: latest.savedAt,
          parts: partCountSql,
        })
        .from(drawerItems)
        .leftJoin(latest, eq(latest.itemId, drawerItems.id))
        .where(where)
        .orderBy(
          desc(sql`coalesce(${latest.savedAt}, ${drawerItems.createdAt})`),
          asc(drawerItems.id),
        )
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize);
      return {
        items: rows.map((r) =>
          summaryOf(
            r.item,
            Number(r.version ?? 0),
            r.savedAt ? new Date(r.savedAt) : null,
            r.parts === null || r.parts === undefined ? null : Number(r.parts),
          ),
        ),
        total: total?.n ?? 0,
        page: query.page,
        pageSize: query.pageSize,
      };
    });
  }

  /** An item with its versions (without content) and where each was given as a paper. */
  get(ctx: SchoolContext, id: string): Promise<DrawerItem> {
    return this.read(ctx, async (tx) => {
      const item = await this.item(tx, id);
      const versions = await tx
        .select()
        .from(drawerVersions)
        .where(eq(drawerVersions.itemId, id))
        .orderBy(asc(drawerVersions.version));
      const given = await tx
        .select({ paper: drawerGivenPapers, withdrawnAt: attachments.cancelledAt })
        .from(drawerGivenPapers)
        .innerJoin(attachments, eq(attachments.id, drawerGivenPapers.attachmentId))
        .where(eq(drawerGivenPapers.itemId, id))
        .orderBy(asc(drawerGivenPapers.createdAt));
      const last = versions.at(-1);
      return {
        ...summaryOf(
          item,
          last?.version ?? 0,
          last?.createdAt ?? null,
          last ? partCountOf(item.genre, last.content) : null,
        ),
        versions: versions.map((v) =>
          versionSummaryOf(
            v,
            given.filter((g) => g.paper.versionId === v.id),
          ),
        ),
      };
    });
  }

  /** The content of a version: the latest when `version` is left out. */
  version(ctx: SchoolContext, id: string, version?: number): Promise<DrawerVersion> {
    return this.read(ctx, async (tx) => {
      await this.item(tx, id);
      const row = await this.versionRow(tx, id, version);
      const given = await tx
        .select({ paper: drawerGivenPapers, withdrawnAt: attachments.cancelledAt })
        .from(drawerGivenPapers)
        .innerJoin(attachments, eq(attachments.id, drawerGivenPapers.attachmentId))
        .where(eq(drawerGivenPapers.versionId, row.id));
      return {
        ...versionSummaryOf(row, given),
        itemId: id,
        content: row.content as Record<string, unknown>,
      };
    });
  }

  create(ctx: SchoolContext, input: CreateDrawerItem): Promise<DrawerSaved> {
    const content = checkContent(input.genre, input.content);
    const id = newId('drawerItem');
    const versionId = newId('drawerVersion');
    return this.write(ctx, async (tx) => {
      const description = await describe(tx, {
        title: input.title,
        folder: input.folder ?? null,
        classGroupId: input.classGroupId ?? null,
        classLevel: input.classLevel ?? null,
        topics: input.topics,
        isTemplate: input.isTemplate,
      });
      await tx.insert(drawerItems).values({
        id,
        schoolId: ctx.schoolId,
        ownerId: ctx.userId,
        genre: input.genre,
        ...description,
      });
      await tx.insert(drawerVersions).values(versionValues(ctx, id, versionId, 1, content));
      return {
        result: saved(id, versionId, 1, content.sha256, false),
        record: {
          action: 'drawer.create',
          targetId: id,
          details: { genre: input.genre, versionId, version: 1, sha256: content.sha256 },
        },
      };
    });
  }

  /**
   * A new version from the one the teacher was working on. A newer version saved meanwhile is a
   * conflict (409, `drawer_version_conflict`): never a silent overwrite. A genre that merges
   * (`lesson_deck`, LEZ-6) joins the two by itself when they touch different fields and answers
   * the conflict with the fields to choose otherwise. The same content as the latest version makes
   * no new version; the same as an earlier one is said (`identicalTo`).
   */
  async newVersion(
    ctx: SchoolContext,
    id: string,
    input: NewDrawerVersion,
    via: 'save' | 'upload' = 'save',
  ): Promise<DrawerSaved> {
    const versionId = newId('drawerVersion');
    const same = await this.read(ctx, async (tx) => {
      const item = await this.item(tx, id);
      if (item.cancelledAt) return null;
      const next = await this.nextContent(tx, item, input);
      return next.content.sha256 === next.latest.sha256
        ? saved(id, next.latest.id, next.latest.version, next.latest.sha256, true, {
            mergedWith: next.mergedWith,
          })
        : null;
    });
    if (same) return same;
    return this.write(ctx, async (tx) => {
      // Locks the item: two saves at the same time are one after the other.
      const [item] = await tx
        .select()
        .from(drawerItems)
        .where(eq(drawerItems.id, id))
        .for('update');
      if (!item) throw missing();
      if (item.cancelledAt)
        throw unprocessable('drawer_item_withdrawn', 'L’elemento è ritirato: non prende versioni.');
      const { content, latest, mergedWith } = await this.nextContent(tx, item, input);
      const version = latest.version + 1;
      const [earlier] = await tx
        .select({ version: drawerVersions.version })
        .from(drawerVersions)
        .where(and(eq(drawerVersions.itemId, id), eq(drawerVersions.sha256, content.sha256)))
        .orderBy(desc(drawerVersions.version))
        .limit(1);
      const identicalTo = earlier?.version ?? null;
      await tx.insert(drawerVersions).values(versionValues(ctx, id, versionId, version, content));
      return {
        result: saved(id, versionId, version, content.sha256, false, { identicalTo, mergedWith }),
        record: {
          action: 'drawer.version',
          targetId: id,
          details: {
            versionId,
            version,
            basedOn: input.basedOn,
            sha256: content.sha256,
            via,
            ...(mergedWith ? { mergedWith } : {}),
            ...(identicalTo ? { identicalTo } : {}),
          },
        },
      };
    });
  }

  /**
   * The content the next version would have: the one sent when it is based on the latest version,
   * the merge when the genre merges, otherwise the conflict.
   */
  private async nextContent(
    tx: TenantTransaction,
    item: ItemRow,
    input: NewDrawerVersion,
  ): Promise<{ content: CheckedContent; latest: VersionRow; mergedWith: number | null }> {
    const content = checkContent(item.genre, input.content);
    const latest = await this.versionRow(tx, item.id);
    const check = checkNewDrawerVersion(latest.version, input.basedOn);
    if (check.ok) return { content, latest, mergedWith: null };
    if (check.reason === 'unknown_version')
      throw badRequest('drawer_version_unknown', 'Questa versione non esiste.');
    const merge = GENRE_HOOKS[item.genre]?.merge;
    const message = `Nel frattempo è stata salvata la versione ${check.latest}: aprila e unisci le modifiche.`;
    if (!merge) throw conflict(DRAWER_VERSION_CONFLICT, message);
    const base = await this.versionRow(tx, item.id, input.basedOn);
    const merged = merge(
      base.content as Record<string, unknown>,
      content.value,
      latest.content as Record<string, unknown>,
    );
    if (!merged.ok)
      throw conflict(
        DRAWER_VERSION_CONFLICT,
        `Nel frattempo è stata salvata la versione ${check.latest} e alcune modifiche toccano gli stessi campi: scegli quale tenere.`,
        { latest: check.latest, conflicts: merged.conflicts },
      );
    return {
      content: checkContent(item.genre, merged.content),
      latest,
      mergedWith: latest.version,
    };
  }

  /** Title, folder, class, topics, template: the description, without a new version. */
  describe(ctx: SchoolContext, id: string, input: DescribeDrawerItem) {
    return this.write(ctx, async (tx) => {
      const item = await this.item(tx, id);
      if (item.cancelledAt)
        throw unprocessable('drawer_item_withdrawn', 'L’elemento è ritirato: non si modifica.');
      const description = await describe(tx, {
        title: input.title ?? item.title,
        folder: input.folder === undefined ? item.folder : input.folder,
        classGroupId: input.classGroupId === undefined ? item.classGroupId : input.classGroupId,
        classLevel: input.classLevel === undefined ? item.classLevel : input.classLevel,
        topics: input.topics ?? item.topics,
        isTemplate: input.isTemplate ?? item.isTemplate,
      });
      await tx.update(drawerItems).set(description).where(eq(drawerItems.id, id));
      return {
        result: { id },
        record: {
          action: 'drawer.describe',
          targetId: id,
          details: { fields: Object.keys(input) },
        } satisfies ActionRecord,
      };
    });
  }

  /**
   * A new item with the same first version as one of this one (the latest by default). A test
   * paper takes a new seed: its row B and its orders come out different.
   */
  duplicate(ctx: SchoolContext, id: string, input: DuplicateDrawerItem): Promise<DrawerSaved> {
    const copyId = newId('drawerItem');
    const versionId = newId('drawerVersion');
    return this.write(ctx, async (tx) => {
      const item = await this.item(tx, id);
      const source = await this.versionRow(tx, id, input.version);
      const copied =
        item.genre === 'test_paper'
          ? reseeded(source.content as Record<string, unknown>)
          : (source.content as Record<string, unknown>);
      const content = checkContent(item.genre, copied);
      await tx.insert(drawerItems).values({
        id: copyId,
        schoolId: ctx.schoolId,
        ownerId: ctx.userId,
        genre: item.genre,
        title: input.title ?? item.title,
        folder: item.folder,
        classGroupId: item.classGroupId,
        classLevel: item.classLevel,
        topics: item.topics,
        isTemplate: false,
      });
      await tx.insert(drawerVersions).values(versionValues(ctx, copyId, versionId, 1, content));
      return {
        result: saved(copyId, versionId, 1, content.sha256, false),
        record: {
          action: 'drawer.duplicate',
          targetId: copyId,
          details: { from: id, fromVersion: source.version, versionId, sha256: content.sha256 },
        },
      };
    });
  }

  /**
   * Withdrawn with a reason, never deleted: it leaves the list and stays readable among the
   * withdrawn ones. A version given as an assessment's paper asks the teacher to say so.
   */
  withdraw(ctx: SchoolContext, id: string, input: WithdrawDrawerItem) {
    return this.write(ctx, async (tx) => {
      const item = await this.item(tx, id);
      const given = await tx
        .select({ id: drawerGivenPapers.id })
        .from(drawerGivenPapers)
        .innerJoin(attachments, eq(attachments.id, drawerGivenPapers.attachmentId))
        .where(and(eq(drawerGivenPapers.itemId, id), isNull(attachments.cancelledAt)));
      const check = checkDrawerWithdrawal({
        withdrawn: item.cancelledAt !== null,
        givenPapers: given.length,
        acknowledged: input.givenPapersAcknowledged,
      });
      if (!check.ok)
        throw check.reason === 'already_withdrawn'
          ? unprocessable('drawer_item_withdrawn', 'L’elemento è già ritirato.')
          : unprocessable(
              'drawer_item_given',
              `Una versione è la prova di ${check.givenPapers === 1 ? 'una verifica' : `${check.givenPapers} verifiche`}: conferma il ritiro, la prova resta alla verifica.`,
            );
      await tx
        .update(drawerItems)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(drawerItems.id, id));
      return {
        result: { id },
        record: {
          action: 'drawer.withdraw',
          targetId: id,
          details: { reason: input.reason, givenPapers: given.length },
        },
      };
    });
  }

  /**
   * A version of a test paper becomes the paper of a planned assessment (PRV-1): an attachment of
   * the assessment, with its rules of release and readers, without the corrections and the drawer
   * id (the class reads it after the release). The assessment remembers which version it was.
   */
  async givePaper(ctx: SchoolContext, id: string, version: number, input: GiveDrawerPaper) {
    const { item, row } = await this.read(ctx, async (tx) => {
      const found = await this.item(tx, id);
      if (found.genre !== 'test_paper')
        throw unprocessable(
          'drawer_not_a_paper',
          'Solo una prova diventa la prova di una verifica.',
        );
      if (found.cancelledAt) throw unprocessable('drawer_item_withdrawn', 'L’elemento è ritirato.');
      await requireOwnerAccess(tx, ctx, 'assessment', input.assessmentId, 'write');
      return { item: found, row: await this.versionRow(tx, id, version) };
    });
    const body = Buffer.from(`${JSON.stringify(paperCopy(row.content), null, 2)}\n`);
    const check = checkUpload({
      bytes: body,
      filename: `${item.title}.json`,
      maxBytes: this.config.ATTACHMENT_MAX_BYTES,
      allowedTypes: ASSESSMENT_PAPER_TYPES,
    });
    if (!check.ok) throw unprocessable('drawer_paper_refused', 'La prova non si allega.');
    const sha256 = drawerFingerprintOfBytes(body);
    if (this.scanner) {
      const scan = await this.scanner.scan(body).catch(() => null);
      if (!scan)
        throw unprocessable(
          'virus_scan_failed',
          'Non è stato possibile controllare il file: riprova.',
        );
      if (!scan.clean)
        throw unprocessable('file_infected', 'Il file contiene un virus e non è stato caricato.');
    }
    const attachmentId = newId('attachment');
    const storageKey = `${ctx.schoolId}/${attachmentId}`;
    await this.storage.put(storageKey, body, check.contentType);
    const givenId = newId('drawerGivenPaper');
    return this.write(ctx, async (tx) => {
      await requireOwnerAccess(tx, ctx, 'assessment', input.assessmentId, 'write', { sha256 });
      await tx.insert(attachments).values({
        id: attachmentId,
        schoolId: ctx.schoolId,
        ownerKind: 'assessment',
        ownerId: input.assessmentId,
        filename: check.filename,
        contentType: check.contentType,
        sizeBytes: body.length,
        sha256,
        storageKey,
        uploadedBy: ctx.userId,
      });
      await tx.insert(drawerGivenPapers).values({
        id: givenId,
        schoolId: ctx.schoolId,
        itemId: id,
        versionId: row.id,
        assessmentId: input.assessmentId,
        attachmentId,
        givenBy: ctx.userId,
      });
      return {
        result: { id: givenId, attachmentId },
        record: {
          action: 'drawer.give_paper',
          targetId: id,
          details: {
            versionId: row.id,
            version: row.version,
            assessmentId: input.assessmentId,
            attachmentId,
            sha256,
          },
        },
      };
    });
  }

  /** A read of the drawer: only the teacher's own rows exist in this transaction. */
  private read<T>(ctx: SchoolContext, work: (tx: TenantTransaction) => Promise<T>): Promise<T> {
    requireTeacher(ctx);
    return this.actions.read(ctx, async (tx) => {
      await asDrawerOwner(tx, ctx.userId);
      return work(tx);
    });
  }

  private write<T>(
    ctx: SchoolContext,
    work: (tx: TenantTransaction) => Promise<{ result: T; record: ActionRecord }>,
  ): Promise<T> {
    requireTeacher(ctx);
    return this.actions.write(ctx, async (tx) => {
      await asDrawerOwner(tx, ctx.userId);
      return work(tx);
    });
  }

  private async item(tx: TenantTransaction, id: string): Promise<ItemRow> {
    const [row] = await tx.select().from(drawerItems).where(eq(drawerItems.id, id));
    if (!row) throw missing();
    return row;
  }

  private async versionRow(
    tx: TenantTransaction,
    itemId: string,
    version?: number,
  ): Promise<VersionRow> {
    const [row] = await tx
      .select()
      .from(drawerVersions)
      .where(
        version === undefined
          ? eq(drawerVersions.itemId, itemId)
          : and(eq(drawerVersions.itemId, itemId), eq(drawerVersions.version, version)),
      )
      .orderBy(desc(drawerVersions.version))
      .limit(1);
    if (!row) throw notFound('drawer_version_not_found', 'Versione inesistente.');
    return row;
  }
}

/** Only who teaches has a drawer: never students, families or the office. */
function requireTeacher(ctx: SchoolContext): void {
  if (!hasCapability(ctx, 'teaching'))
    throw forbidden('drawer_teachers_only', 'Il cassetto è dei docenti.');
}

// A colleague's item and a missing one answer the same: nothing tells that it exists.
const missing = () => notFound('drawer_item_not_found', 'Elemento del cassetto inesistente.');

interface CheckedContent {
  value: Record<string, unknown>;
  contentVersion: number;
  sha256: string;
  sizeBytes: number;
}

/** What genres add to the drawer's rules (LEZ-6 for `lesson_deck`). */
const GENRE_HOOKS: Partial<Record<DrawerGenre, DrawerGenreHooks>> = {
  lesson_deck: LESSON_DECK_HOOKS,
};

/** The content checked with the schema of its genre, its size and the server's fingerprint. */
function checkContent(genre: DrawerGenre, content: Record<string, unknown>): CheckedContent {
  const schema = DRAWER_CONTENT_SCHEMAS[genre];
  if (!schema)
    throw unprocessable(
      'drawer_genre_not_ready',
      'Questo genere del cassetto non si salva ancora: arriva con il suo strumento.',
    );
  const parsed = schema.safeParse(content);
  if (!parsed.success)
    throw badRequest(
      'drawer_content_invalid',
      'Il contenuto non è un file valido di questo genere.',
    );
  const hooks = GENRE_HOOKS[genre];
  const value = hooks ? hooks.store(content) : content;
  const sizeBytes = Buffer.byteLength(JSON.stringify(value));
  if (sizeBytes > DRAWER_CONTENT_MAX_BYTES)
    throw badRequest('drawer_content_too_large', 'Il contenuto è troppo grande.');
  const version = (value as { version?: unknown }).version;
  return {
    value,
    contentVersion: hooks ? hooks.contentVersion(value) : typeof version === 'number' ? version : 1,
    sha256: hooks ? hooks.fingerprint(value) : drawerFingerprint(value),
    sizeBytes,
  };
}

/** The description checked: folder and topics normalized, the class of this school. */
async function describe(
  tx: TenantTransaction,
  input: {
    title: string;
    folder: string | null;
    classGroupId: string | null;
    classLevel: number | null;
    topics: readonly string[];
    isTemplate: boolean;
  },
) {
  const folder = normalizeDrawerFolder(input.folder ?? '');
  if (!folder.ok)
    throw badRequest(
      'drawer_folder_invalid',
      folder.reason === 'too_deep'
        ? 'La cartella ha troppi livelli (al massimo otto).'
        : 'Il nome di una cartella è troppo lungo (al massimo 80 caratteri).',
    );
  if (input.classGroupId) {
    const [found] = await tx
      .select({ id: classGroups.id })
      .from(classGroups)
      .where(eq(classGroups.id, input.classGroupId));
    if (!found) throw badRequest('class_not_found', 'Classe inesistente.');
  }
  return {
    title: input.title.trim(),
    folder: folder.folder,
    classGroupId: input.classGroupId,
    classLevel: input.classLevel,
    topics: normalizeDrawerTopics(input.topics),
    isTemplate: input.isTemplate,
  };
}

function versionValues(
  ctx: SchoolContext,
  itemId: string,
  id: string,
  version: number,
  content: CheckedContent,
) {
  return {
    id,
    schoolId: ctx.schoolId,
    itemId,
    version,
    content: content.value,
    contentVersion: content.contentVersion,
    sha256: content.sha256,
    sizeBytes: content.sizeBytes,
    createdBy: ctx.userId,
  };
}

/** A copy of the file of «Verifica» with a new seed and no drawer item (it gets its own). */
function reseeded(file: Record<string, unknown>): Record<string, unknown> {
  const data = file.data as Record<string, unknown> | undefined;
  const paper = data?.paper as Record<string, unknown> | undefined;
  if (!data || !paper) return file;
  const seed = randomInt(1, 2 ** 31);
  return { ...file, data: { ...data, paper: { ...paper, seed }, corrections: [], drawer: null } };
}

/** What goes to the assessment: the paper, the grid and the scale; no corrections, no drawer. */
function paperCopy(content: unknown): unknown {
  const file = content as Record<string, unknown>;
  const data = file.data as Record<string, unknown> | undefined;
  if (!data || !('paper' in data)) return file;
  return { ...file, data: { ...data, corrections: [], drawer: null } };
}

function drawerFingerprintOfBytes(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

function saved(
  id: string,
  versionId: string,
  version: number,
  sha256: string,
  sameAsPrevious: boolean,
  more: { identicalTo?: number | null; mergedWith?: number | null } = {},
): DrawerSaved {
  return {
    id,
    versionId,
    version,
    sha256,
    sameAsPrevious,
    identicalTo: more.identicalTo ?? null,
    mergedWith: more.mergedWith ?? null,
  };
}

/**
 * The parts of the latest version of the item of the row, in the database: the exercises of a test
 * paper (in every section), the slides of a presentation, null for other genres. The same as
 * `partCountOf`, without reading the contents of a whole page of items.
 */
const partCountSql = sql<number | null>`(
  select case ${drawerItems.genre}
    when 'test_paper' then (
      select coalesce(sum(case when jsonb_typeof(s -> 'exercises') = 'array'
        then jsonb_array_length(s -> 'exercises') else 0 end), 0)
      from jsonb_array_elements(case when jsonb_typeof(v.content -> 'data' -> 'paper' -> 'sections') = 'array'
        then v.content -> 'data' -> 'paper' -> 'sections' else '[]'::jsonb end) s)
    when 'lesson_deck' then (
      case when jsonb_typeof(v.content -> 'slides') = 'array'
        then jsonb_array_length(v.content -> 'slides') else 0 end)
    end
  from drawer_versions v
  where v.item_id = ${drawerItems.id}
  order by v.version desc
  limit 1)`.as('part_count');

/** The parts of a content: exercises of a test paper, slides of a presentation (TOOL-49). */
export function partCountOf(genre: string, content: unknown): number | null {
  const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const field = (v: unknown, key: string): unknown =>
    v && typeof v === 'object' ? (v as Record<string, unknown>)[key] : undefined;
  if (genre === 'test_paper')
    return array(field(field(field(content, 'data'), 'paper'), 'sections')).reduce<number>(
      (n, section) => n + array(field(section, 'exercises')).length,
      0,
    );
  if (genre === 'lesson_deck') return array(field(content, 'slides')).length;
  return null;
}

function summaryOf(
  row: ItemRow,
  latestVersion: number,
  savedAt: Date | null,
  partCount: number | null,
): DrawerItemSummary {
  return {
    id: row.id,
    genre: row.genre,
    title: row.title,
    folder: row.folder,
    classGroupId: row.classGroupId,
    classLevel: row.classLevel,
    topics: row.topics,
    isTemplate: row.isTemplate,
    latestVersion,
    partCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: (savedAt ?? row.createdAt).toISOString(),
    withdrawal: cancellationOf(row),
  };
}

function versionSummaryOf(
  row: VersionRow,
  given: { paper: typeof drawerGivenPapers.$inferSelect; withdrawnAt: Date | null }[],
): DrawerVersionSummary {
  return {
    id: row.id,
    version: row.version,
    contentVersion: row.contentVersion,
    sha256: row.sha256,
    sizeBytes: row.sizeBytes,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    givenPapers: given.map((g) => ({
      id: g.paper.id,
      assessmentId: g.paper.assessmentId,
      attachmentId: g.paper.attachmentId,
      givenAt: g.paper.createdAt.toISOString(),
      withdrawn: g.withdrawnAt !== null,
    })),
  };
}
