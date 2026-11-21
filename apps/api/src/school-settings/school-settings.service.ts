import { Injectable } from '@nestjs/common';
import type { CreatedResponse, GradeSettings, SignInSettings } from '@registro/contracts';
import { schools, type TenantTransaction } from '@registro/db';
import { DEFAULT_SIGN_IN_POLICY, effectiveRoles, schoolSignInPolicy } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { PRESIDENZA_ROLES, requireAnyRole, STAFF_ROLES } from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden, unprocessable } from '../common/api-errors';
import { requireRecentSignIn } from '../school-context/recent-sign-in';
import type { SchoolContext } from '../school-context/school-context';
import { type CriteriaGroup, schoolOf } from './criteria';

/** The school's own criteria, read by the staff and changed by the presidenza, every change audited. */
@Injectable()
export class SchoolSettingsService {
  constructor(private readonly actions: SchoolActions) {}

  /** A group of criteria (`criteria.ts`), as the staff reads it. */
  criteria<T>(ctx: SchoolContext, group: CriteriaGroup<T>): Promise<T> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const school = await schoolOf(tx);
      if (!school) throw new Error('school row not visible in its own context');
      return group.read(school);
    });
  }

  /** Changed by the presidenza after the decision of the collegio, audited with the new values. */
  updateCriteria<T>(
    ctx: SchoolContext,
    group: CriteriaGroup<T>,
    input: T,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, group.writers ?? PRESIDENZA_ROLES);
    group.check?.(input);
    return this.actions.write(ctx, async (tx) => {
      if (group.recentSignIn) await requireRecentSignIn(tx, ctx);
      await requireRestrictedFields(tx, ctx, group, input);
      await group.verify?.(tx, input);
      await tx.update(schools).set(group.write(input)).where(eq(schools.id, ctx.schoolId));
      return {
        result: { id: ctx.schoolId },
        record: {
          action: group.action,
          targetId: ctx.schoolId,
          details: input as Record<string, unknown>,
        },
      };
    });
  }

  grades(ctx: SchoolContext): Promise<GradeSettings> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, (tx) => gradeSettingsOf(tx));
  }

  signIn(ctx: SchoolContext): Promise<SignInSettings> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, (tx) => signInSettingsOf(tx));
  }

  /**
   * Turns the school's password off for some roles. Only roles that have one by default count
   * (families have none); the presidenza cannot shut itself out of the session it is using.
   */
  updateSignIn(ctx: SchoolContext, input: SignInSettings): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    const disabled = [...new Set(input.passwordDisabledFor)]
      .filter((role) => DEFAULT_SIGN_IN_POLICY[role].includes('password'))
      .sort();
    const after = effectiveRoles(ctx.roles, ctx.signInMethod, schoolSignInPolicy(disabled));
    if (!after.some((role) => PRESIDENZA_ROLES.includes(role)))
      throw unprocessable(
        'locks_yourself_out',
        'Così perderesti l’accesso con cui sei entrato: entra con SPID o CIE e riprova.',
      );
    return this.actions.write(ctx, async (tx) => {
      await requireRecentSignIn(tx, ctx);
      await tx
        .update(schools)
        .set({ passwordDisabledRoles: disabled })
        .where(eq(schools.id, ctx.schoolId));
      return {
        result: { id: ctx.schoolId },
        record: {
          action: 'school.sign_in_settings',
          targetId: ctx.schoolId,
          details: { passwordDisabledFor: disabled },
        },
      };
    });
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

/** Sign-in rules of the school: read by the staff, changed by the presidenza. */
export async function signInSettingsOf(tx: TenantTransaction): Promise<SignInSettings> {
  const [school] = await tx.select({ disabled: schools.passwordDisabledRoles }).from(schools);
  return { passwordDisabledFor: school?.disabled ?? [] };
}

/** The grade criteria of the school of the transaction (RLS shows only that school). */
export async function gradeSettingsOf(tx: TenantTransaction): Promise<GradeSettings> {
  const [school] = await tx.select({ passMark: schools.passMark }).from(schools);
  return { passMark: school ? Number(school.passMark) : 6 };
}

/** A restricted field of the group (`CriteriaGroup.restricted`) changes only by its roles. */
async function requireRestrictedFields<T>(
  tx: TenantTransaction,
  ctx: SchoolContext,
  group: CriteriaGroup<T>,
  input: T,
): Promise<void> {
  const restricted = Object.entries(group.restricted ?? {}) as [keyof T, readonly string[]][];
  if (restricted.length === 0) return;
  const school = await schoolOf(tx);
  if (!school) return;
  const current = group.read(school);
  for (const [field, roles] of restricted) {
    if (input[field] === undefined || input[field] === current[field]) continue;
    if (!ctx.effectiveRoles.some((r) => roles.includes(r)))
      throw forbidden('role_required', 'Questa scelta la cambia la presidenza.');
  }
}
