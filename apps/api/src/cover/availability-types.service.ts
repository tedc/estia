import { Injectable } from '@nestjs/common';
import type {
  AvailabilityType,
  CreatedResponse,
  OrderAvailabilityTypes,
  SaveAvailabilityType,
} from '@registro/contracts';
import { availabilityTypes, type TenantTransaction } from '@registro/db';
import { newId } from '@registro/domain';
import { asc, eq } from 'drizzle-orm';
import { PRESIDENZA_ROLES, requireAnyRole, STAFF_ADMIN_ROLES } from '../common/access';
import { SchoolActions } from '../common/actions';
import { notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';

/**
 * A starting point the school may take, change or ignore: the types the register's first school
 * used. Never applied on its own.
 */
export const SUGGESTED_AVAILABILITY_TYPES = [
  'Ora «D» del sostegno',
  'A disposizione',
  'Potenziamento',
  'Progetto',
] as const;

/**
 * The school's own types of hour at disposal (8/11): the presidenza names them and puts them in
 * order, and the cover dashboard proposes typed hours in that order. Archived, never deleted.
 */
@Injectable()
export class AvailabilityTypesService {
  constructor(private readonly actions: SchoolActions) {}

  list(ctx: SchoolContext): Promise<AvailabilityType[]> {
    requireAnyRole(ctx, [...new Set([...STAFF_ADMIN_ROLES, ...PRESIDENZA_ROLES])]);
    return this.actions.read(ctx, async (tx) =>
      (await rowsOf(tx)).map((t) => ({
        id: t.id,
        name: t.name,
        position: t.position,
        archived: t.archivedAt !== null,
      })),
    );
  }

  create(ctx: SchoolContext, input: SaveAvailabilityType): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    const id = newId('availabilityType');
    return this.actions.write(ctx, async (tx) => {
      const active = (await rowsOf(tx)).filter((t) => t.archivedAt === null);
      await tx
        .insert(availabilityTypes)
        .values({ id, schoolId: ctx.schoolId, name: input.name, position: active.length });
      return {
        result: { id },
        record: { action: 'availability_type.create', targetId: id, details: { ...input } },
      };
    });
  }

  /** The suggested types, after the ones the school already has; only those it lacks by name. */
  createSuggested(ctx: SchoolContext): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const rows = await rowsOf(tx);
      const names = new Set(rows.map((t) => t.name.toLowerCase()));
      let position = rows.filter((t) => t.archivedAt === null).length;
      const added = SUGGESTED_AVAILABILITY_TYPES.filter((n) => !names.has(n.toLowerCase())).map(
        (name) => ({
          id: newId('availabilityType'),
          schoolId: ctx.schoolId,
          name,
          position: position++,
        }),
      );
      if (added.length > 0) await tx.insert(availabilityTypes).values(added);
      return {
        result: { id: ctx.schoolId },
        record: {
          action: 'availability_type.create_suggested',
          targetId: ctx.schoolId,
          details: { names: added.map((t) => t.name) },
        },
      };
    });
  }

  rename(ctx: SchoolContext, id: string, input: SaveAvailabilityType): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const before = await typeOf(tx, id);
      await tx
        .update(availabilityTypes)
        .set({ name: input.name })
        .where(eq(availabilityTypes.id, id));
      return {
        result: { id },
        record: {
          action: 'availability_type.rename',
          targetId: id,
          details: { from: before.name, to: input.name },
        },
      };
    });
  }

  /** The types in use, first to last: all of them, each once. */
  order(ctx: SchoolContext, input: OrderAvailabilityTypes): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const active = (await rowsOf(tx)).filter((t) => t.archivedAt === null);
      const ids = new Set(input.ids);
      if (
        ids.size !== input.ids.length ||
        ids.size !== active.length ||
        active.some((t) => !ids.has(t.id))
      )
        throw unprocessable(
          'order_incomplete',
          'Metti in ordine tutti i tipi in uso, ognuno una volta sola.',
        );
      for (const [position, typeId] of input.ids.entries())
        await tx
          .update(availabilityTypes)
          .set({ position })
          .where(eq(availabilityTypes.id, typeId));
      return {
        result: { id: ctx.schoolId },
        record: {
          action: 'availability_type.order',
          targetId: ctx.schoolId,
          details: { ids: input.ids },
        },
      };
    });
  }

  /**
   * Out of use: no longer offered for new hours, and the hours that still have it count as plain
   * hours at disposal. The others close the gap.
   */
  archive(ctx: SchoolContext, id: string): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const type = await typeOf(tx, id);
      if (type.archivedAt) throw unprocessable('already_archived', 'Il tipo è già fuori uso.');
      await tx
        .update(availabilityTypes)
        .set({ archivedAt: new Date() })
        .where(eq(availabilityTypes.id, id));
      const rest = (await rowsOf(tx)).filter((t) => t.archivedAt === null && t.id !== id);
      for (const [position, t] of rest.entries())
        if (t.position !== position)
          await tx
            .update(availabilityTypes)
            .set({ position })
            .where(eq(availabilityTypes.id, t.id));
      return {
        result: { id },
        record: { action: 'availability_type.archive', targetId: id, details: { name: type.name } },
      };
    });
  }
}

/** The types in use by position, then the archived ones. */
export async function rowsOf(tx: TenantTransaction) {
  const rows = await tx
    .select()
    .from(availabilityTypes)
    .orderBy(asc(availabilityTypes.position), asc(availabilityTypes.createdAt));
  return [...rows.filter((t) => t.archivedAt === null), ...rows.filter((t) => t.archivedAt)];
}

/** A type in use, for a new hour at disposal. */
export async function activeTypeOf(tx: TenantTransaction, id: string) {
  const [row] = await tx.select().from(availabilityTypes).where(eq(availabilityTypes.id, id));
  if (!row || row.archivedAt)
    throw unprocessable(
      'availability_type_not_found',
      'Questo tipo di ora a disposizione non è in uso.',
    );
  return row;
}

async function typeOf(tx: TenantTransaction, id: string) {
  const [row] = await tx.select().from(availabilityTypes).where(eq(availabilityTypes.id, id));
  if (!row)
    throw notFound('availability_type_not_found', 'Tipo di ora a disposizione inesistente.');
  return row;
}
