import { Injectable } from '@nestjs/common';
import type {
  CreatedResponse,
  CreateNoteCategory,
  Note,
  NoteCategory,
  OrderNoteCategories,
  UpdateNoteCategory,
} from '@registro/contracts';
import { noteCategories, type notes, type TenantTransaction } from '@registro/db';
import { countsAsDisciplinary, newId } from '@registro/domain';
import { asc, eq } from 'drizzle-orm';
import { PRESIDENZA_ROLES, requireAnyRole, STAFF_ROLES } from '../common/access';
import { SchoolActions } from '../common/actions';
import { notFound, unprocessable } from '../common/api-errors';
import { cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

/**
 * A starting point the school may take, change or ignore: the two kinds of note the register had
 * before 8/11. Never applied on its own.
 */
export const SUGGESTED_NOTE_CATEGORIES = [
  { label: 'Disciplinare', baseKind: 'disciplinary', countsForRisk: true, visibleToFamily: true },
  { label: 'Didattica', baseKind: 'didactic', countsForRisk: false, visibleToFamily: true },
] as const;

type CategoryRow = typeof noteCategories.$inferSelect;

/**
 * The school's own categories of note (CONF-5, 8/11): the presidenza names them, puts them in
 * order and says whether they count as disciplinary and whether families see them by default.
 * Archived, never deleted; every change is in audit_log.
 */
@Injectable()
export class NoteCategoriesService {
  constructor(private readonly actions: SchoolActions) {}

  /** The staff read them: teachers choose one when they write a note. */
  list(ctx: SchoolContext): Promise<NoteCategory[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => (await categoryRowsOf(tx)).map(toNoteCategory));
  }

  create(ctx: SchoolContext, input: CreateNoteCategory): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    const id = newId('noteCategory');
    return this.actions.write(ctx, async (tx) => {
      const active = (await categoryRowsOf(tx)).filter((c) => c.archivedAt === null);
      await tx.insert(noteCategories).values({
        id,
        schoolId: ctx.schoolId,
        label: input.label,
        baseKind: input.baseKind,
        countsForRisk: input.countsForRisk,
        visibleToFamily: input.visibleToFamily,
        position: active.length,
      });
      return {
        result: { id },
        record: { action: 'note_category.create', targetId: id, details: { ...input } },
      };
    });
  }

  /** The suggested categories, after the school's own; only those it lacks by label. */
  createSuggested(ctx: SchoolContext): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const rows = await categoryRowsOf(tx);
      const labels = new Set(rows.map((c) => c.label.toLowerCase()));
      let position = rows.filter((c) => c.archivedAt === null).length;
      const added = SUGGESTED_NOTE_CATEGORIES.filter((c) => !labels.has(c.label.toLowerCase())).map(
        (c) => ({ ...c, id: newId('noteCategory'), schoolId: ctx.schoolId, position: position++ }),
      );
      if (added.length > 0) await tx.insert(noteCategories).values(added);
      return {
        result: { id: ctx.schoolId },
        record: {
          action: 'note_category.create_suggested',
          targetId: ctx.schoolId,
          details: { labels: added.map((c) => c.label) },
        },
      };
    });
  }

  /** Label and choices; the base kind stays, so notes already written keep their kind. */
  update(ctx: SchoolContext, id: string, input: UpdateNoteCategory): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const before = await categoryOf(tx, id);
      await tx
        .update(noteCategories)
        .set({
          label: input.label,
          countsForRisk: input.countsForRisk,
          visibleToFamily: input.visibleToFamily,
        })
        .where(eq(noteCategories.id, id));
      return {
        result: { id },
        record: {
          action: 'note_category.update',
          targetId: id,
          details: {
            from: {
              label: before.label,
              countsForRisk: before.countsForRisk,
              visibleToFamily: before.visibleToFamily,
            },
            to: { ...input },
          },
        },
      };
    });
  }

  /** The categories in use, first to last: all of them, each once. */
  order(ctx: SchoolContext, input: OrderNoteCategories): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const active = (await categoryRowsOf(tx)).filter((c) => c.archivedAt === null);
      const ids = new Set(input.ids);
      if (
        ids.size !== input.ids.length ||
        ids.size !== active.length ||
        active.some((c) => !ids.has(c.id))
      )
        throw unprocessable(
          'order_incomplete',
          'Metti in ordine tutte le categorie in uso, ognuna una volta sola.',
        );
      for (const [position, categoryId] of input.ids.entries())
        await tx.update(noteCategories).set({ position }).where(eq(noteCategories.id, categoryId));
      return {
        result: { id: ctx.schoolId },
        record: {
          action: 'note_category.order',
          targetId: ctx.schoolId,
          details: { ids: input.ids },
        },
      };
    });
  }

  /**
   * Out of use: no longer offered for new notes. The notes that have it keep it, and keep
   * counting as the category says.
   */
  archive(ctx: SchoolContext, id: string): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const category = await categoryOf(tx, id);
      if (category.archivedAt)
        throw unprocessable('already_archived', 'La categoria è già fuori uso.');
      await tx
        .update(noteCategories)
        .set({ archivedAt: new Date() })
        .where(eq(noteCategories.id, id));
      const rest = (await categoryRowsOf(tx)).filter((c) => c.archivedAt === null && c.id !== id);
      for (const [position, c] of rest.entries())
        if (c.position !== position)
          await tx.update(noteCategories).set({ position }).where(eq(noteCategories.id, c.id));
      return {
        result: { id },
        record: {
          action: 'note_category.archive',
          targetId: id,
          details: { label: category.label },
        },
      };
    });
  }
}

function toNoteCategory(c: CategoryRow): NoteCategory {
  return {
    id: c.id,
    label: c.label,
    baseKind: c.baseKind,
    countsForRisk: c.countsForRisk,
    visibleToFamily: c.visibleToFamily,
    position: c.position,
    archived: c.archivedAt !== null,
  };
}

/** The categories in use by position, then the archived ones. */
export async function categoryRowsOf(tx: TenantTransaction): Promise<CategoryRow[]> {
  const rows = await tx
    .select()
    .from(noteCategories)
    .orderBy(asc(noteCategories.position), asc(noteCategories.createdAt));
  return [...rows.filter((c) => c.archivedAt === null), ...rows.filter((c) => c.archivedAt)];
}

/** All the school's categories by id, archived ones too (old notes point at them). */
export async function categoriesById(tx: TenantTransaction): Promise<Map<string, CategoryRow>> {
  return new Map((await categoryRowsOf(tx)).map((c) => [c.id, c]));
}

/** A category in use, for a new note. */
export async function activeCategoryOf(tx: TenantTransaction, id: string): Promise<CategoryRow> {
  const [row] = await tx.select().from(noteCategories).where(eq(noteCategories.id, id));
  if (!row || row.archivedAt)
    throw unprocessable('note_category_not_found', 'Questa categoria di nota non è in uso.');
  return row;
}

async function categoryOf(tx: TenantTransaction, id: string): Promise<CategoryRow> {
  const [row] = await tx.select().from(noteCategories).where(eq(noteCategories.id, id));
  if (!row) throw notFound('note_category_not_found', 'Categoria di nota inesistente.');
  return row;
}

/** Whether a stored note counts as disciplinary, by the school's category or by its kind. */
export function noteCountsAsDisciplinary(
  note: Pick<typeof notes.$inferSelect, 'kind' | 'categoryId'>,
  categories: Map<string, CategoryRow>,
): boolean {
  return countsAsDisciplinary(note, note.categoryId ? categories.get(note.categoryId) : null);
}

/** The API view of a stored note, with its category. */
export function toNote(
  row: typeof notes.$inferSelect,
  studentIds: string[],
  categories: Map<string, CategoryRow>,
): Note {
  const category = row.categoryId ? categories.get(row.categoryId) : undefined;
  return {
    id: row.id,
    classGroupId: row.classGroupId,
    kind: row.kind,
    category: category ? { id: category.id, label: category.label } : null,
    countsAsDisciplinary: countsAsDisciplinary(row, category),
    date: row.date,
    text: row.text,
    authorId: row.authorId,
    studentIds,
    visibleToFamily: row.visibleToFamily,
    cancellation: cancellationOf(row),
  };
}
