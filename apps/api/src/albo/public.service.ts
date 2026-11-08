import { Inject, Injectable } from '@nestjs/common';
import type { PublicAlbo, PublicNoticesQuery, PublicTransparency } from '@registro/contracts';
import {
  attachments,
  type Database,
  protocolEntries,
  publicNotices,
  type TenantTransaction,
  transparencyItems,
  transparencySections,
  withTenant,
} from '@registro/db';
import {
  type Id,
  protocolSignature,
  publicNoticeSignature,
  publicNoticeStatus,
  transparencyIsPublic,
} from '@registro/domain';
import { and, asc, desc, eq, gte, inArray, isNull, lt, lte, sql } from 'drizzle-orm';
import { todayInItaly } from '../common/access';
import { notFound } from '../common/api-errors';
import { DATABASE, STORAGE } from '../common/tokens';
import { publicOrganigramIn } from '../organization/public-organigram';
import type { FileStorage } from '../storage/storage';
import { replacements } from './transparency.service';

export interface PublicSchool {
  id: Id<'school'>;
  name: string;
  ministryCode: string;
}

const fileFields = {
  id: attachments.id,
  ownerId: attachments.ownerId,
  filename: attachments.filename,
  contentType: attachments.contentType,
  sizeBytes: attachments.sizeBytes,
  sha256: attachments.sha256,
};

/**
 * The public pages of a school, read without signing in: the albo online and Amministrazione
 * trasparente. The school is found by its codice meccanografico through a narrow function
 * (`registro_public_school`), then everything is read under the tenant policies of that school,
 * and only what is published leaves: the fields of the act, never who published it. The
 * organigram, when the school publishes it, leaves with names and assignments only (ORG-2).
 */
@Injectable()
export class PublicPagesService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(STORAGE) private readonly storage: FileStorage,
  ) {}

  async albo(ministryCode: string, query: PublicNoticesQuery): Promise<PublicAlbo> {
    const school = await this.school(ministryCode);
    const today = todayInItaly();
    const notices = await withTenant(this.db, school.id, async (tx) => {
      const rows = await tx
        .select({ n: publicNotices, p: protocolEntries })
        .from(publicNotices)
        .leftJoin(protocolEntries, eq(protocolEntries.id, publicNotices.protocolEntryId))
        .where(
          query.view === 'current'
            ? and(lte(publicNotices.publishedFrom, today), gte(publicNotices.publishedUntil, today))
            : lt(publicNotices.publishedUntil, today),
        )
        .orderBy(desc(publicNotices.year), desc(publicNotices.number));
      const files = await filesOf(
        tx,
        'public_notice',
        rows.map((r) => r.n.id),
      );
      return rows.map(({ n, p }) => {
        const status = publicNoticeStatus({ ...n, cancelled: n.cancelledAt !== null }, today);
        const file = status === 'published' ? files.get(n.id)?.[0] : undefined;
        // Past its period an act leaves the albo (Garante, linee guida 2014): the public archive
        // keeps number, kind and dates, not the subject nor the reason of an annulment, which
        // may name people. The office still reads them in `GET /albo/notices`.
        const archived = n.publishedUntil < today;
        return {
          id: n.id,
          number: n.number,
          year: n.year,
          signature: publicNoticeSignature(n.number, n.year),
          kind: n.kind,
          subject: archived ? null : n.subject,
          status,
          publishedFrom: n.publishedFrom,
          publishedUntil: n.publishedUntil,
          protocolSignature: p ? protocolSignature(p.number, p.year) : null,
          document: file ?? null,
          cancelledAt: n.cancelledAt?.toISOString() ?? null,
          cancellationReason: archived ? null : n.cancellationReason,
        };
      });
    });
    return {
      school: { name: school.name, ministryCode: school.ministryCode },
      view: query.view,
      notices,
    };
  }

  async transparency(ministryCode: string): Promise<PublicTransparency> {
    const school = await this.school(ministryCode);
    const today = todayInItaly();
    const { sections, organigram } = await withTenant(this.db, school.id, async (tx) => {
      const rows = await tx
        .select()
        .from(transparencySections)
        .where(isNull(transparencySections.cancelledAt))
        .orderBy(asc(transparencySections.position));
      const items = await currentItems(tx);
      const files = await filesOf(
        tx,
        'transparency_item',
        items.map((i) => i.id),
      );
      const slugOf = new Map(rows.map((r) => [r.id, r.slug]));
      const sections = rows.map((s) => ({
        slug: s.slug,
        title: s.title,
        parentSlug: s.parentId ? (slugOf.get(s.parentId) ?? null) : null,
        items: items
          .filter((i) => i.sectionId === s.id)
          .map((i) => ({
            id: i.id,
            title: i.title,
            body: i.body,
            url: i.url,
            updatedAt: i.createdAt.toISOString(),
            files: files.get(i.id) ?? [],
          })),
      }));
      return { sections, organigram: await publicOrganigramIn(tx, today) };
    });
    return {
      school: { name: school.name, ministryCode: school.ministryCode },
      organigram,
      sections,
    };
  }

  /**
   * A file of a public page: the document of an act while it is in publication (not after, nor
   * once annulled), or a file of a content that stands. Anything else is not found.
   */
  async file(ministryCode: string, attachmentId: string) {
    const school = await this.school(ministryCode);
    const row = await withTenant(this.db, school.id, async (tx) => {
      const [found] = await tx
        .select()
        .from(attachments)
        .where(and(eq(attachments.id, attachmentId), isNull(attachments.cancelledAt)));
      if (!found) return null;
      if (found.ownerKind === 'public_notice') {
        const [n] = await tx
          .select()
          .from(publicNotices)
          .where(eq(publicNotices.id, found.ownerId));
        const status =
          n && publicNoticeStatus({ ...n, cancelled: n.cancelledAt !== null }, todayInItaly());
        return status === 'published' ? found : null;
      }
      if (found.ownerKind === 'transparency_item') {
        const items = await currentItems(tx);
        return items.some((i) => i.id === found.ownerId) ? found : null;
      }
      return null;
    });
    if (!row) throw notFound('file_not_public', 'File non pubblicato.');
    return { row, body: await this.storage.get(row.storageKey) };
  }

  private school(ministryCode: string): Promise<PublicSchool> {
    return publicSchool(this.db, ministryCode);
  }
}

/**
 * A school found by its codice meccanografico, for a public page, through the narrow function
 * `registro_public_school`: its id, to read under its tenant policies, and its name.
 */
export async function publicSchool(db: Database, ministryCode: string): Promise<PublicSchool> {
  const result = await db.execute<{ school_id: string; school_name: string }>(
    sql`select school_id, school_name from registro_public_school(${ministryCode})`,
  );
  const found = result.rows[0];
  if (!found) throw notFound('school_not_found', 'Scuola inesistente.');
  return { id: found.school_id as Id<'school'>, name: found.school_name, ministryCode };
}

/** The contents that stand: not withdrawn, not replaced, in a section that is not retired. */
async function currentItems(tx: TenantTransaction) {
  const rows = await tx
    .select({ i: transparencyItems })
    .from(transparencyItems)
    .innerJoin(transparencySections, eq(transparencySections.id, transparencyItems.sectionId))
    .where(and(isNull(transparencyItems.cancelledAt), isNull(transparencySections.cancelledAt)))
    .orderBy(desc(transparencyItems.createdAt));
  const replaced = await replacements(tx);
  // Five years on, a content leaves the public pages (D.Lgs. 33/2013, art. 8, c. 3).
  const today = todayInItaly();
  return rows
    .map((r) => r.i)
    .filter((i) => !replaced.has(i.id))
    .filter((i) => transparencyIsPublic(todayInItaly(i.createdAt), today));
}

async function filesOf(
  tx: TenantTransaction,
  ownerKind: 'public_notice' | 'transparency_item',
  ownerIds: string[],
) {
  const map = new Map<
    string,
    { id: string; filename: string; contentType: string; sizeBytes: number; sha256: string }[]
  >();
  if (ownerIds.length === 0) return map;
  const rows = await tx
    .select(fileFields)
    .from(attachments)
    .where(
      and(
        eq(attachments.ownerKind, ownerKind),
        inArray(attachments.ownerId, ownerIds),
        isNull(attachments.cancelledAt),
      ),
    )
    .orderBy(asc(attachments.createdAt));
  for (const { ownerId, ...file } of rows) map.set(ownerId, [...(map.get(ownerId) ?? []), file]);
  return map;
}
