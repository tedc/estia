import type { TenantTransaction } from '@registro/db';
import type { PaperReader } from '@registro/domain';
import { hasAnyRole, hasCapability, requireClassReadAccess, teachesClass } from '../common/access';
import type { SchoolContext } from '../school-context/school-context';

/**
 * Who is asking about the paper of an assessment (PRV-1): its teacher, the presidenza, another
 * teacher of the class, a student or family of the class, or anyone else (the office included:
 * the paper is not one of its records). `paperAccess` of the domain decides what each may do.
 */
export async function paperReaderOf(
  tx: TenantTransaction,
  ctx: SchoolContext,
  assessment: { teacherId: string; classGroupId: string },
  today: string,
): Promise<PaperReader> {
  if (assessment.teacherId === ctx.userId) return 'author';
  if (hasCapability(ctx, 'presidenza')) return 'presidenza';
  if (
    hasAnyRole(ctx, ['teacher', 'class_coordinator']) &&
    (await teachesClass(tx, ctx.userId, assessment.classGroupId, today))
  )
    return 'class_teacher';
  if (hasAnyRole(ctx, ['guardian', 'student'])) {
    const member = await requireClassReadAccess(tx, ctx, assessment.classGroupId, today).then(
      () => true,
      () => false,
    );
    if (member) return 'class_member';
  }
  return 'other';
}
