import { protocolClasses, type TenantTransaction } from '@registro/db';
import { DEFAULT_TITOLARIO, newId, parentTitolarioCode } from '@registro/domain';
import { isNull, sql } from 'drizzle-orm';
import { unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';

/**
 * The class of the titolario with `code`, for a document a use case protocols by itself (a
 * request of the personnel, a signed circular). A class of the default titolario the school does
 * not have yet is added (with its parent, if that is missing too), so the document is never left
 * unregistered: a signed circular must not leave the school with a titolario of two classes that
 * then refuses every request of the personnel. Only a code outside the default titolario is refused.
 */
export async function titolarioClass(
  tx: TenantTransaction,
  ctx: SchoolContext,
  code: string,
  what: string,
): Promise<string> {
  // The first documents of a school may arrive together: the titolario is read and completed one
  // at a time, so the second one finds the class the first one created.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`titolario:${ctx.schoolId}`}))`);
  const active = await tx
    .select({ id: protocolClasses.id, code: protocolClasses.code })
    .from(protocolClasses)
    .where(isNull(protocolClasses.cancelledAt));
  const found = active.find((c) => c.code === code);
  if (found) return found.id;
  if (!DEFAULT_TITOLARIO.some((k) => k.code === code))
    throw unprocessable(
      'protocol_class_missing',
      `Il titolario della scuola non ha la classe ${code} (${what}).`,
    );
  let parentId: string | null = null;
  for (const c of [parentTitolarioCode(code), code]) {
    const klass = DEFAULT_TITOLARIO.find((k) => k.code === c);
    if (!klass) continue;
    const existing = active.find((a) => a.code === klass.code);
    if (existing) {
      parentId = existing.id;
      continue;
    }
    const id = newId('protocolClass');
    await tx.insert(protocolClasses).values({
      id,
      schoolId: ctx.schoolId,
      code: klass.code,
      title: klass.title,
      parentId,
      createdBy: ctx.userId,
    });
    parentId = id;
  }
  if (!parentId) throw unprocessable('protocol_class_missing', 'Titolario predefinito incompleto.');
  return parentId;
}
