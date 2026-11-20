import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  CreateExemption,
  CreateReligionChoice,
  CreateStandingPermission,
  Exemption,
  ReligionChoiceResponse,
  StandingPermissionResponse,
} from '@registro/contracts';
import {
  classGroups,
  enrollments,
  exemptions,
  religionChoices,
  standingPermissions,
  type TenantTransaction,
} from '@registro/db';
import { checkWeekdays, formatClock, newId, parseClock } from '@registro/domain';
import { and, asc, eq } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  hasAnyRole,
  hasCapability,
  isAdmin,
  PRESIDENZA_ROLES,
  relationToStudent,
  requireAnyRole,
  requireClassRegisterAccess,
  requireSpecialData,
  specialRelation,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound } from '../common/api-errors';
import { linkDeliberation, requireAuthorisingDeliberation } from '../deliberations/authorising';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

type Cancellable = typeof religionChoices | typeof exemptions | typeof standingPermissions;

/**
 * Standing arrangements of a student that shape the roll call: the choice about religion
 * teaching for the year, exemptions, standing permissions to leave early or enter late.
 */
@Injectable()
export class ArrangementsService {
  constructor(private readonly actions: SchoolActions) {}

  // ── Religion ───────────────────────────────────────────────────────────────

  /** One standing choice per student and year (a second one is refused: cancel it first). */
  createReligionChoice(ctx: SchoolContext, input: CreateReligionChoice): Promise<CreatedResponse> {
    requireSpecialData(ctx);
    const id = newId('religionChoice');
    return this.actions.write(ctx, async (tx) => {
      await tx.insert(religionChoices).values({
        id,
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        schoolYearId: input.schoolYearId,
        choice: input.choice,
        recordedBy: ctx.userId,
      });
      // The choice itself is special-category data: the audit row does not repeat it.
      return {
        result: { id },
        record: {
          action: 'religion_choice.create',
          targetId: id,
          details: { studentId: input.studentId, schoolYearId: input.schoolYearId },
        },
      };
    });
  }

  cancelReligionChoice(ctx: SchoolContext, id: string, input: CancelRequest) {
    requireSpecialData(ctx);
    return this.cancel(ctx, religionChoices, id, input, 'religion_choice');
  }

  /** The choices of the students enrolled in a class: its staff only. */
  classReligionChoices(
    ctx: SchoolContext,
    classGroupId: string,
  ): Promise<ReligionChoiceResponse[]> {
    return this.actions.read(ctx, async (tx) => {
      // The class staff, or who keeps special-category data: running the register is not enough.
      if (!hasCapability(ctx, 'students.special')) {
        // Without it, an administrator reads as what else they are: a teacher of the class or
        // nobody; everyone else goes through the class register (teachers, substitutes).
        if (isAdmin(ctx) && !hasAnyRole(ctx, ['teacher', 'class_coordinator']))
          requireSpecialData(ctx);
        const asStaff = {
          ...ctx,
          effectiveRoles: ctx.effectiveRoles.filter((r) => !ADMIN_ROLES.includes(r)),
        };
        await requireClassRegisterAccess(tx, asStaff, classGroupId, todayInItaly());
      }
      const rows = await tx
        .select({ choice: religionChoices })
        .from(religionChoices)
        .innerJoin(
          enrollments,
          and(
            eq(enrollments.studentId, religionChoices.studentId),
            eq(enrollments.classGroupId, classGroupId),
          ),
        )
        .innerJoin(
          classGroups,
          and(
            eq(classGroups.id, enrollments.classGroupId),
            eq(classGroups.schoolYearId, religionChoices.schoolYearId),
          ),
        )
        .orderBy(asc(religionChoices.createdAt));
      return rows.map(({ choice: r }) => ({
        id: r.id,
        studentId: r.studentId,
        schoolYearId: r.schoolYearId,
        choice: r.choice,
        recordedBy: r.recordedBy,
        cancellation: cancellationOf(r),
      }));
    });
  }

  // ── Exemptions ─────────────────────────────────────────────────────────────

  createExemption(ctx: SchoolContext, input: CreateExemption): Promise<CreatedResponse> {
    requireSpecialData(ctx);
    const id = newId('exemption');
    return this.actions.write(ctx, async (tx) => {
      await tx.insert(exemptions).values({
        id,
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        kind: input.kind,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        note: input.note ?? null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'exemption.create',
          targetId: id,
          details: { studentId: input.studentId, kind: input.kind },
        },
      };
    });
  }

  cancelExemption(ctx: SchoolContext, id: string, input: CancelRequest) {
    requireSpecialData(ctx);
    return this.cancel(ctx, exemptions, id, input, 'exemption');
  }

  /** Exemptions (religion among them) are special-category data: every read is traced. */
  studentExemptions(ctx: SchoolContext, studentId: string): Promise<Exemption[]> {
    const refusal = {
      action: 'exemption.read_refused',
      targetId: studentId,
      details: { studentId },
    };
    return this.actions.recordedRead(ctx, refusal, async (tx) => {
      await specialRelation(tx, ctx, studentId, todayInItaly());
      const rows = await tx
        .select()
        .from(exemptions)
        .where(eq(exemptions.studentId, studentId))
        .orderBy(asc(exemptions.startsOn));
      const result = rows.map((r) => ({
        id: r.id,
        studentId: r.studentId,
        kind: r.kind,
        startsOn: r.startsOn,
        endsOn: r.endsOn,
        note: r.note,
        recordedBy: r.recordedBy,
        cancellation: cancellationOf(r),
      }));
      return {
        result,
        record: {
          action: 'exemption.read',
          targetId: studentId,
          details: { studentId, count: result.length },
        },
      };
    });
  }

  // ── Standing permissions ───────────────────────────────────────────────────

  createPermission(ctx: SchoolContext, input: CreateStandingPermission): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    if (!checkWeekdays(input.weekdays))
      throw badRequest(
        'invalid_weekdays',
        'Giorni della settimana da 1 (lunedì) a 7, senza ripetizioni.',
      );
    const id = newId('standingPermission');
    return this.actions.write(ctx, async (tx) => {
      if (input.deliberationId)
        await requireAuthorisingDeliberation(tx, input.deliberationId, ['teachers_board']);
      await tx.insert(standingPermissions).values({
        id,
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        kind: input.kind,
        weekdays: [...input.weekdays].sort(),
        clockTime: input.clockTime,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        reason: input.reason,
        countsAsDerogation: input.countsAsDerogation,
        grantedBy: ctx.userId,
      });
      if (input.deliberationId)
        await linkDeliberation(tx, ctx, input.deliberationId, 'standing_permission', id);
      return {
        result: { id },
        record: {
          action: 'standing_permission.create',
          targetId: id,
          details: { studentId: input.studentId, kind: input.kind },
        },
      };
    });
  }

  cancelPermission(ctx: SchoolContext, id: string, input: CancelRequest) {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.cancel(ctx, standingPermissions, id, input, 'standing_permission');
  }

  studentPermissions(ctx: SchoolContext, studentId: string): Promise<StandingPermissionResponse[]> {
    return this.actions.read(ctx, async (tx) => {
      await relationToStudent(tx, ctx, studentId, todayInItaly());
      const rows = await tx
        .select()
        .from(standingPermissions)
        .where(eq(standingPermissions.studentId, studentId))
        .orderBy(asc(standingPermissions.startsOn));
      return rows.map(toPermission);
    });
  }

  private cancel(
    ctx: SchoolContext,
    table: Cancellable,
    id: string,
    input: CancelRequest,
    name: string,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx: TenantTransaction) => {
      const [row] = await tx.select({ id: table.id }).from(table).where(eq(table.id, id));
      if (!row) throw notFound(`${name}_not_found`, 'Elemento inesistente.');
      await tx.update(table).set(cancellationBy(ctx, input.reason)).where(eq(table.id, id));
      return { result: { id }, record: { action: `${name}.cancel`, targetId: id, details: input } };
    });
  }
}

export function toPermission(
  r: typeof standingPermissions.$inferSelect,
): StandingPermissionResponse {
  return {
    id: r.id,
    studentId: r.studentId,
    kind: r.kind,
    weekdays: r.weekdays,
    clockTime: formatClock(parseClock(r.clockTime) as number),
    startsOn: r.startsOn,
    endsOn: r.endsOn,
    reason: r.reason,
    countsAsDerogation: r.countsAsDerogation,
    grantedBy: r.grantedBy,
    cancellation: cancellationOf(r),
  };
}
