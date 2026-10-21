import { Injectable } from '@nestjs/common';
import type { CreatedResponse, GradeSettings } from '@registro/contracts';
import { schools, type TenantTransaction } from '@registro/db';
import { eq } from 'drizzle-orm';
import { PRESIDENZA_ROLES, requireAnyRole, STAFF_ROLES } from '../common/access';
import { SchoolActions } from '../common/actions';
import type { SchoolContext } from '../school-context/school-context';

/** The school's own criteria, read by the staff and changed by the presidenza, every change audited. */
@Injectable()
export class SchoolSettingsService {
  constructor(private readonly actions: SchoolActions) {}

  grades(ctx: SchoolContext): Promise<GradeSettings> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, (tx) => gradeSettingsOf(tx));
  }

  updateGrades(ctx: SchoolContext, input: GradeSettings): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await tx
        .update(schools)
        .set({ passMark: input.passMark.toFixed(2) })
        .where(eq(schools.id, ctx.schoolId));
      return {
        result: { id: ctx.schoolId },
        record: { action: 'school.grade_settings', targetId: ctx.schoolId, details: input },
      };
    });
  }
}

/** The grade criteria of the school of the transaction (RLS shows only that school). */
export async function gradeSettingsOf(tx: TenantTransaction): Promise<GradeSettings> {
  const [school] = await tx.select({ passMark: schools.passMark }).from(schools);
  return { passMark: school ? Number(school.passMark) : 6 };
}
