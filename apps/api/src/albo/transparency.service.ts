import { Injectable } from '@nestjs/common';
import type {
  AddTransparencySection,
  CancelRequest,
  CreatedResponse,
  LoadedSections,
  PublishTransparencyItem,
  TransparencyItem,
  TransparencyItemListQuery,
  TransparencySection,
} from '@registro/contracts';
import {
  type TenantTransaction,
  transparencyItems,
  transparencySections,
  users,
} from '@registro/db';
import { DEFAULT_TRANSPARENCY_SECTIONS, newId, parentTransparencySlug } from '@registro/domain';
import { and, asc, desc, eq, isNull, max } from 'drizzle-orm';
import { hasCapability } from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { isAlboReader, requirePublisher } from './albo.service';

/**
 * Amministrazione trasparente (D.Lgs. 33/2013): a tree of sections the school configures, with a
 * default after the annex of the decree, and the contents published in them. A content is not
 * edited: a new one replaces it, or it is withdrawn with a reason.
 */
@Injectable()
export class TransparencyService {
  constructor(private readonly actions: SchoolActions) {}

  sections(ctx: SchoolContext): Promise<TransparencySection[]> {
    requireReader(ctx);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(transparencySections)
        .orderBy(asc(transparencySections.position));
      return rows.map((r) => ({
        id: r.id,
        slug: r.slug,
        title: r.title,
        parentId: r.parentId,
        position: r.position,
        cancellation: cancellationOf(r),
      }));
    });
  }

  addSection(ctx: SchoolContext, input: AddTransparencySection): Promise<CreatedResponse> {
    requireResponsible(ctx);
    const id = newId('transparencySection');
    return this.actions.write(ctx, async (tx) => {
      const active = await activeSections(tx);
      if (active.has(input.slug))
        throw unprocessable('section_slug_taken', 'Esiste già una sezione con questo percorso.');
      const parent = parentTransparencySlug(input.slug);
      const parentId = parent ? active.get(parent) : null;
      if (parentId === undefined)
        throw unprocessable('parent_section_missing', `Manca la sezione ${parent}.`);
      await tx.insert(transparencySections).values({
        id,
        schoolId: ctx.schoolId,
        slug: input.slug,
        title: input.title,
        parentId,
        position: (await lastPosition(tx)) + 1,
        createdBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'transparency.section_add', targetId: id, details: input },
      };
    });
  }

  /** The default sections: adds the paths the school does not have yet, in the default order. */
  loadDefaults(ctx: SchoolContext): Promise<LoadedSections> {
    requireResponsible(ctx);
    return this.actions.write(ctx, async (tx) => {
      const active = await activeSections(tx);
      let position = await lastPosition(tx);
      let added = 0;
      for (const s of DEFAULT_TRANSPARENCY_SECTIONS) {
        if (active.has(s.slug)) continue;
        const parent = parentTransparencySlug(s.slug);
        const parentId = parent ? active.get(parent) : null;
        if (parentId === undefined) continue;
        const id = newId('transparencySection');
        position += 1;
        await tx.insert(transparencySections).values({
          id,
          schoolId: ctx.schoolId,
          slug: s.slug,
          title: s.title,
          parentId,
          position,
          createdBy: ctx.userId,
        });
        active.set(s.slug, id);
        added += 1;
      }
      return {
        result: { added },
        record: {
          action: 'transparency.sections_load',
          targetId: ctx.schoolId,
          details: { added },
        },
      };
    });
  }

  /** A section leaves the public page; its contents stay recorded. */
  retireSection(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireResponsible(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(transparencySections)
        .where(eq(transparencySections.id, id));
      if (!row) throw notFound('section_not_found', 'Sezione inesistente.');
      if (row.cancelledAt) throw unprocessable('already_retired', 'La sezione è già ritirata.');
      const [child] = await tx
        .select({ id: transparencySections.id })
        .from(transparencySections)
        .where(
          and(eq(transparencySections.parentId, id), isNull(transparencySections.cancelledAt)),
        );
      if (child) throw unprocessable('section_has_children', 'Ritira prima le sottosezioni.');
      await tx
        .update(transparencySections)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(transparencySections.id, id));
      return {
        result: { id },
        record: { action: 'transparency.section_retire', targetId: id, details: input },
      };
    });
  }

  items(ctx: SchoolContext, query: TransparencyItemListQuery): Promise<TransparencyItem[]> {
    requireReader(ctx);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({ i: transparencyItems, by: users.displayName })
        .from(transparencyItems)
        .innerJoin(users, eq(users.id, transparencyItems.publishedBy))
        .where(query.sectionId ? eq(transparencyItems.sectionId, query.sectionId) : undefined)
        .orderBy(desc(transparencyItems.createdAt));
      const replacedBy = await replacements(tx);
      return rows.map(({ i, by }) => ({
        id: i.id,
        sectionId: i.sectionId,
        title: i.title,
        body: i.body,
        url: i.url,
        replacesId: i.replacesId,
        replacedById: replacedBy.get(i.id) ?? null,
        publishedAt: i.createdAt.toISOString(),
        publishedBy: i.publishedBy,
        publishedByName: by,
        cancellation: cancellationOf(i),
      }));
    });
  }

  publish(ctx: SchoolContext, input: PublishTransparencyItem): Promise<CreatedResponse> {
    requirePublisher(ctx);
    const id = newId('transparencyItem');
    return this.actions.write(ctx, async (tx) => {
      const [section] = await tx
        .select({ cancelledAt: transparencySections.cancelledAt })
        .from(transparencySections)
        .where(eq(transparencySections.id, input.sectionId));
      if (!section || section.cancelledAt)
        throw unprocessable('unknown_section', 'La sezione non esiste o è ritirata.');
      if (input.replacesId) {
        const [old] = await tx
          .select()
          .from(transparencyItems)
          .where(eq(transparencyItems.id, input.replacesId));
        if (!old) throw notFound('transparency_item_not_found', 'Contenuto inesistente.');
        if (old.sectionId !== input.sectionId)
          throw unprocessable(
            'replaced_in_another_section',
            'Si sostituisce nella stessa sezione.',
          );
        if (old.cancelledAt || (await replacements(tx)).has(old.id))
          throw unprocessable('not_current', 'Il contenuto è già ritirato o sostituito.');
      }
      await tx.insert(transparencyItems).values({
        id,
        schoolId: ctx.schoolId,
        sectionId: input.sectionId,
        title: input.title,
        body: input.body ?? null,
        url: input.url ?? null,
        replacesId: input.replacesId ?? null,
        publishedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'transparency.publish', targetId: id, details: input },
      };
    });
  }

  withdraw(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requirePublisher(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(transparencyItems).where(eq(transparencyItems.id, id));
      if (!row) throw notFound('transparency_item_not_found', 'Contenuto inesistente.');
      if (row.cancelledAt) throw unprocessable('already_cancelled', 'Il contenuto è già ritirato.');
      await tx
        .update(transparencyItems)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(transparencyItems.id, id));
      return {
        result: { id },
        record: { action: 'transparency.withdraw', targetId: id, details: input },
      };
    });
  }
}

/** Which content replaced which, among the contents that stand: old id → new id. */
export async function replacements(tx: TenantTransaction): Promise<Map<string, string>> {
  const rows = await tx
    .select({ id: transparencyItems.id, replacesId: transparencyItems.replacesId })
    .from(transparencyItems)
    .where(isNull(transparencyItems.cancelledAt));
  const map = new Map<string, string>();
  for (const r of rows) if (r.replacesId) map.set(r.replacesId, r.id);
  return map;
}

async function activeSections(tx: TenantTransaction): Promise<Map<string, string>> {
  const rows = await tx
    .select({ id: transparencySections.id, slug: transparencySections.slug })
    .from(transparencySections)
    .where(isNull(transparencySections.cancelledAt));
  return new Map(rows.map((r) => [r.slug, r.id]));
}

async function lastPosition(tx: TenantTransaction): Promise<number> {
  const [row] = await tx
    .select({ position: max(transparencySections.position) })
    .from(transparencySections);
  return row?.position ?? 0;
}

function requireReader(ctx: SchoolContext) {
  if (!isAlboReader(ctx))
    throw forbidden(
      'albo_access_required',
      'Amministrazione trasparente la gestiscono la segreteria e la presidenza.',
    );
}

/** Who answers for publication keeps the sections: the principal and the DSGA. */
function requireResponsible(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'albo.cancel'))
    throw forbidden(
      'albo_cancel_required',
      'Le sezioni le tiene il responsabile della pubblicazione: il dirigente o il DSGA.',
    );
}
