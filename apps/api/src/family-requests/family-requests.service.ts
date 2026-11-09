import { Injectable } from '@nestjs/common';
import type {
  AcceptEarlyExitRequest,
  CancelRequest,
  CreatedResponse,
  CreateEarlyExitRequest,
  CreatePaperPickupDelegation,
  CreateStandingPermissionRequest,
  EarlyExitRequest,
  FamilyActSettings,
  GrantStandingPermissionRequest,
  RefuseRequest,
  StandingPermissionRequest,
} from '@registro/contracts';
import {
  attendanceEvents,
  earlyExitRequests,
  enrollments,
  pickupDelegations,
  standingPermissionRequests,
  standingPermissions,
  students,
  type TenantTransaction,
} from '@registro/db';
import {
  checkPickupDelegation,
  checkRequestDecision,
  checkWeekdays,
  newId,
} from '@registro/domain';
import { and, asc, desc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  classOfStudent,
  isAdmin,
  PRESIDENZA_ROLES,
  relationToStudent,
  requireAnyRole,
  requireClassRegisterAccess,
  teachesClass,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { linkDeliberation, requireAuthorisingDeliberation } from '../deliberations/authorising';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { familyActPolicyOf } from '../school-settings/criteria';
import {
  requireEarlyExitDecider,
  requireFamilyChannel,
  requireRequestDates,
  requireRequester,
  requireSigner,
  toExitRequest,
  toPermissionRequest,
} from './family-acts';

const decisionMessages = {
  request_withdrawn: 'La richiesta è stata ritirata.',
  already_decided: 'La richiesta è già stata decisa.',
} as const;

function requireUndecided(row: { cancelledAt: Date | null; decision: string | null }) {
  const check = checkRequestDecision({
    cancelled: row.cancelledAt !== null,
    decision: row.decision,
  });
  if (!check.ok) throw unprocessable(check.reason, decisionMessages[check.reason]);
}

/**
 * The guarded update changed no row: another decision or withdrawal came first between the read
 * and the write. Throwing rolls the whole act back (a permission already inserted included).
 */
function requireUpdated(rows: unknown[]) {
  if (rows.length === 0)
    throw unprocessable(
      'already_decided',
      'La richiesta è già stata decisa o ritirata nel frattempo.',
    );
}

/**
 * Three acts of the family on paper or in the register, as the school chooses (HYB-5): the paper
 * form of a pickup delegation recorded by the office, the request of a standing permission
 * (decided by the presidenza), the request of an early exit for a day (decided by the class or
 * the presidenza, cited by the exit recorded under it).
 */
@Injectable()
export class FamilyRequestsService {
  constructor(private readonly actions: SchoolActions) {}

  /** The school's choice, for whoever relates to the student (families included). */
  settingsFor(ctx: SchoolContext, studentId: string): Promise<FamilyActSettings> {
    return this.actions.read(ctx, async (tx) => {
      await relationToStudent(tx, ctx, studentId, todayInItaly());
      return familyActPolicyOf(tx);
    });
  }

  // ── Pickup delegations on paper ────────────────────────────────────────────

  /**
   * The office records the signed paper form of a delegation: which guardian signed it and the
   * date on it; the scan of the form with the copy of the document is attached to it (optional).
   */
  recordPaperDelegation(
    ctx: SchoolContext,
    studentId: string,
    input: CreatePaperPickupDelegation,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('pickupDelegation');
    return this.actions.write(ctx, async (tx) => {
      requireFamilyChannel(
        (await familyActPolicyOf(tx)).pickupDelegation,
        'paper',
        'pickupDelegation',
      );
      const [student] = await tx.select().from(students).where(eq(students.id, studentId));
      if (!student) throw notFound('student_not_found', 'Studente inesistente.');
      if (input.signedOn > todayInItaly())
        throw unprocessable(
          'signed_in_future',
          'La data scritta sul modulo non può essere nel futuro.',
        );
      const check = checkPickupDelegation({
        validFrom: input.validFrom,
        validTo: input.validTo ?? null,
        studentBirthDate: student.birthDate,
      });
      if (!check.ok)
        throw badRequest(
          check.reason,
          check.reason === 'student_of_age'
            ? 'Lo studente è maggiorenne: non serve una delega.'
            : 'Date in ordine.',
        );
      await requireSigner(tx, studentId, input, 'delegate');
      await tx.insert(pickupDelegations).values({
        id,
        schoolId: ctx.schoolId,
        studentId,
        delegateName: input.delegateName,
        identityDocument: input.identityDocument,
        validFrom: input.validFrom,
        validTo: input.validTo ?? null,
        grantedBy: ctx.userId,
        signedBy: input.signedBy,
        signedOn: input.signedOn,
      });
      // The delegate's name and document stay out of the audit log.
      return {
        result: { id },
        record: {
          action: 'pickup_delegation.record_paper',
          targetId: id,
          details: { studentId, signedBy: input.signedBy, signedOn: input.signedOn },
        },
      };
    });
  }

  // ── Standing permission requests ───────────────────────────────────────────

  requestPermission(
    ctx: SchoolContext,
    studentId: string,
    input: CreateStandingPermissionRequest,
  ): Promise<CreatedResponse> {
    if (!checkWeekdays(input.weekdays))
      throw badRequest(
        'invalid_weekdays',
        'Giorni della settimana da 1 (lunedì) a 7, senza ripetizioni.',
      );
    const id = newId('standingPermissionRequest');
    return this.actions.write(ctx, async (tx) => {
      const where = input.paper ? 'paper' : 'register';
      requireFamilyChannel(
        (await familyActPolicyOf(tx)).standingPermission,
        where,
        'standingPermission',
      );
      await this.requireStudent(tx, studentId);
      if (input.paper) {
        requireAnyRole(ctx, ADMIN_ROLES);
        await requireSigner(tx, studentId, input.paper, 'justify');
      } else await requireRequester(tx, ctx, studentId);
      // A permission is asked while some of its days are still to come; on paper it may be signed
      // once it started (the form of the school bus handed in late).
      requireRequestDates(input.endsOn, input.paper?.signedOn ?? null);
      await tx.insert(standingPermissionRequests).values({
        id,
        schoolId: ctx.schoolId,
        studentId,
        kind: input.kind,
        weekdays: [...input.weekdays].sort(),
        clockTime: input.clockTime,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        reason: input.reason,
        requestedBy: input.paper?.signedBy ?? ctx.userId,
        recordedBy: ctx.userId,
        signedOn: input.paper?.signedOn ?? null,
      });
      return {
        result: { id },
        record: {
          action: 'standing_permission_request.create',
          targetId: id,
          details: { studentId, kind: input.kind, where, signedOn: input.paper?.signedOn ?? null },
        },
      };
    });
  }

  studentPermissionRequests(
    ctx: SchoolContext,
    studentId: string,
  ): Promise<StandingPermissionRequest[]> {
    return this.actions.read(ctx, async (tx) => {
      await relationToStudent(tx, ctx, studentId, todayInItaly());
      const rows = await tx
        .select()
        .from(standingPermissionRequests)
        .where(eq(standingPermissionRequests.studentId, studentId))
        .orderBy(desc(standingPermissionRequests.createdAt));
      return rows.map(toPermissionRequest);
    });
  }

  /** The requests still waiting for the presidenza, oldest first. */
  pendingPermissionRequests(ctx: SchoolContext): Promise<StandingPermissionRequest[]> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(standingPermissionRequests)
        .where(
          and(
            isNull(standingPermissionRequests.decision),
            isNull(standingPermissionRequests.cancelledAt),
          ),
        )
        .orderBy(asc(standingPermissionRequests.createdAt));
      return rows.map(toPermissionRequest);
    });
  }

  /** The presidenza grants the request: the standing permission is made as the family asked. */
  grantPermission(
    ctx: SchoolContext,
    id: string,
    input: GrantStandingPermissionRequest,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    const permissionId = newId('standingPermission');
    return this.actions.write(ctx, async (tx) => {
      const row = await this.permissionRequest(tx, id);
      requireUndecided(row);
      if (input.deliberationId)
        await requireAuthorisingDeliberation(tx, input.deliberationId, ['teachers_board']);
      await tx.insert(standingPermissions).values({
        id: permissionId,
        schoolId: ctx.schoolId,
        studentId: row.studentId,
        kind: row.kind,
        weekdays: row.weekdays,
        clockTime: row.clockTime,
        startsOn: row.startsOn,
        endsOn: row.endsOn,
        reason: row.reason,
        countsAsDerogation: input.countsAsDerogation,
        grantedBy: ctx.userId,
      });
      if (input.deliberationId)
        await linkDeliberation(tx, ctx, input.deliberationId, 'standing_permission', permissionId);
      await this.decidePermission(tx, ctx, id, 'granted', input.note ?? null, permissionId);
      return {
        result: { id: permissionId },
        record: {
          action: 'standing_permission_request.grant',
          targetId: id,
          details: { studentId: row.studentId, standingPermissionId: permissionId },
        },
      };
    });
  }

  refusePermission(ctx: SchoolContext, id: string, input: RefuseRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const row = await this.permissionRequest(tx, id);
      requireUndecided(row);
      await this.decidePermission(tx, ctx, id, 'refused', input.reason, null);
      return {
        result: { id },
        record: {
          action: 'standing_permission_request.refuse',
          targetId: id,
          details: { studentId: row.studentId, reason: input.reason },
        },
      };
    });
  }

  /**
   * Withdrawn while it waits: by who asked or recorded it, or by the office (a paper form
   * recorded by mistake). A decided request is not withdrawn: the permission is cancelled.
   */
  cancelPermissionRequest(
    ctx: SchoolContext,
    id: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const row = await this.permissionRequest(tx, id);
      this.requireWithdrawer(ctx, row);
      requireUndecided(row);
      requireUpdated(
        await tx
          .update(standingPermissionRequests)
          .set(cancellationBy(ctx, input.reason))
          .where(
            and(
              eq(standingPermissionRequests.id, id),
              isNull(standingPermissionRequests.decision),
              isNull(standingPermissionRequests.cancelledAt),
            ),
          )
          .returning({ id: standingPermissionRequests.id }),
      );
      return {
        result: { id },
        record: {
          action: 'standing_permission_request.cancel',
          targetId: id,
          details: { studentId: row.studentId, reason: input.reason },
        },
      };
    });
  }

  // ── Early exit requests ────────────────────────────────────────────────────

  /**
   * An early exit asked by the family: in the register by the guardian or the student of age; on
   * paper (the libretto) recorded by the office or by a teacher of the class that day.
   */
  requestEarlyExit(
    ctx: SchoolContext,
    studentId: string,
    input: CreateEarlyExitRequest,
  ): Promise<CreatedResponse> {
    const id = newId('earlyExitRequest');
    return this.actions.write(ctx, async (tx) => {
      const where = input.paper ? 'paper' : 'register';
      requireFamilyChannel((await familyActPolicyOf(tx)).earlyExit, where, 'earlyExit');
      await this.requireStudent(tx, studentId);
      const classGroupId = await classOfStudent(tx, studentId, input.date);
      if (!classGroupId)
        throw unprocessable(
          'student_not_enrolled',
          'Lo studente non è iscritto a una classe in quella data.',
        );
      if (input.paper) {
        if (!isAdmin(ctx) && !(await teachesClass(tx, ctx.userId, classGroupId, input.date)))
          throw forbidden(
            'may_not_record_paper',
            'Il modulo lo registra la segreteria o un docente della classe.',
          );
        await requireSigner(tx, studentId, input.paper, 'justify');
      } else await requireRequester(tx, ctx, studentId);
      requireRequestDates(input.date, input.paper?.signedOn ?? null);
      await tx.insert(earlyExitRequests).values({
        id,
        schoolId: ctx.schoolId,
        studentId,
        date: input.date,
        clockTime: input.clockTime,
        note: input.note || null,
        requestedBy: input.paper?.signedBy ?? ctx.userId,
        recordedBy: ctx.userId,
        signedOn: input.paper?.signedOn ?? null,
      });
      // The note may say why (health, family): it stays out of the audit log.
      return {
        result: { id },
        record: {
          action: 'early_exit_request.create',
          targetId: id,
          details: { studentId, date: input.date, where },
        },
      };
    });
  }

  studentExitRequests(ctx: SchoolContext, studentId: string): Promise<EarlyExitRequest[]> {
    return this.actions.read(ctx, async (tx) => {
      await relationToStudent(tx, ctx, studentId, todayInItaly());
      const rows = await tx
        .select()
        .from(earlyExitRequests)
        .where(eq(earlyExitRequests.studentId, studentId))
        .orderBy(desc(earlyExitRequests.date));
      return this.withExits(tx, rows);
    });
  }

  /** The early exits asked for the students of a class on a day: for who keeps its register. */
  classExitRequests(
    ctx: SchoolContext,
    classGroupId: string,
    date: string,
  ): Promise<EarlyExitRequest[]> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassRegisterAccess(tx, ctx, classGroupId, date);
      const rows = await tx
        .select({ r: earlyExitRequests })
        .from(earlyExitRequests)
        .innerJoin(enrollments, eq(enrollments.studentId, earlyExitRequests.studentId))
        .where(
          and(
            eq(enrollments.classGroupId, classGroupId),
            eq(earlyExitRequests.date, date),
            lte(enrollments.startsOn, date),
            or(isNull(enrollments.endsOn), gte(enrollments.endsOn, date)),
          ),
        )
        .orderBy(asc(earlyExitRequests.clockTime));
      return this.withExits(
        tx,
        rows.map((x) => x.r),
      );
    });
  }

  acceptExit(
    ctx: SchoolContext,
    id: string,
    input: AcceptEarlyExitRequest,
  ): Promise<CreatedResponse> {
    return this.decideExit(ctx, id, 'granted', input.note ?? null);
  }

  refuseExit(ctx: SchoolContext, id: string, input: RefuseRequest): Promise<CreatedResponse> {
    return this.decideExit(ctx, id, 'refused', input.reason);
  }

  cancelExitRequest(
    ctx: SchoolContext,
    id: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const row = await this.exitRequest(tx, id);
      this.requireWithdrawer(ctx, row);
      requireUndecided(row);
      requireUpdated(
        await tx
          .update(earlyExitRequests)
          .set(cancellationBy(ctx, input.reason))
          .where(
            and(
              eq(earlyExitRequests.id, id),
              isNull(earlyExitRequests.decision),
              isNull(earlyExitRequests.cancelledAt),
            ),
          )
          .returning({ id: earlyExitRequests.id }),
      );
      return {
        result: { id },
        record: {
          action: 'early_exit_request.cancel',
          targetId: id,
          details: { studentId: row.studentId, reason: input.reason },
        },
      };
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private decideExit(
    ctx: SchoolContext,
    id: string,
    decision: 'granted' | 'refused',
    note: string | null,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const row = await this.exitRequest(tx, id);
      await requireEarlyExitDecider(tx, ctx, row);
      requireUndecided(row);
      requireUpdated(
        await tx
          .update(earlyExitRequests)
          .set({ decision, decidedBy: ctx.userId, decidedAt: new Date(), decisionNote: note })
          .where(
            and(
              eq(earlyExitRequests.id, id),
              isNull(earlyExitRequests.decision),
              isNull(earlyExitRequests.cancelledAt),
            ),
          )
          .returning({ id: earlyExitRequests.id }),
      );
      return {
        result: { id },
        record: {
          action:
            decision === 'granted' ? 'early_exit_request.accept' : 'early_exit_request.refuse',
          targetId: id,
          details: { studentId: row.studentId, date: row.date },
        },
      };
    });
  }

  private async decidePermission(
    tx: TenantTransaction,
    ctx: SchoolContext,
    id: string,
    decision: 'granted' | 'refused',
    note: string | null,
    standingPermissionId: string | null,
  ) {
    requireUpdated(
      await tx
        .update(standingPermissionRequests)
        .set({
          decision,
          decidedBy: ctx.userId,
          decidedAt: new Date(),
          decisionNote: note,
          standingPermissionId,
        })
        .where(
          and(
            eq(standingPermissionRequests.id, id),
            isNull(standingPermissionRequests.decision),
            isNull(standingPermissionRequests.cancelledAt),
          ),
        )
        .returning({ id: standingPermissionRequests.id }),
    );
  }

  private requireWithdrawer(ctx: SchoolContext, row: { requestedBy: string; recordedBy: string }) {
    if (isAdmin(ctx) || row.requestedBy === ctx.userId || row.recordedBy === ctx.userId) return;
    throw forbidden(
      'may_not_withdraw',
      'La ritira chi l’ha chiesta o registrata, o la segreteria.',
    );
  }

  private async requireStudent(tx: TenantTransaction, studentId: string) {
    const [student] = await tx
      .select({ id: students.id })
      .from(students)
      .where(eq(students.id, studentId));
    if (!student) throw notFound('student_not_found', 'Studente inesistente.');
  }

  private async permissionRequest(tx: TenantTransaction, id: string) {
    const [row] = await tx
      .select()
      .from(standingPermissionRequests)
      .where(eq(standingPermissionRequests.id, id));
    if (!row)
      throw notFound('standing_permission_request_not_found', 'Richiesta di permesso inesistente.');
    return row;
  }

  private async exitRequest(tx: TenantTransaction, id: string) {
    const [row] = await tx.select().from(earlyExitRequests).where(eq(earlyExitRequests.id, id));
    if (!row) throw notFound('early_exit_request_not_found', 'Richiesta di uscita inesistente.');
    return row;
  }

  /** Each request with the standing early exit recorded under it, in one query. */
  private async withExits(
    tx: TenantTransaction,
    rows: (typeof earlyExitRequests.$inferSelect)[],
  ): Promise<EarlyExitRequest[]> {
    const ids = rows.map((r) => r.id);
    const exits =
      ids.length === 0
        ? []
        : await tx
            .select({ id: attendanceEvents.id, requestId: attendanceEvents.earlyExitRequestId })
            .from(attendanceEvents)
            .where(
              and(
                inArray(attendanceEvents.earlyExitRequestId, ids),
                isNull(attendanceEvents.cancelledAt),
              ),
            );
    const byRequest = new Map(exits.map((e) => [e.requestId, e.id]));
    return rows.map((r) => toExitRequest(r, byRequest.get(r.id) ?? null));
  }
}
