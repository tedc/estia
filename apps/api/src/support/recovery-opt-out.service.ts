import { Injectable } from '@nestjs/common';
import type { CancelRequest, CreatedResponse, DeclareRecoveryOptOut } from '@registro/contracts';
import {
  recoveryOptOuts,
  scrutinies,
  scrutinyDebts,
  students,
  type TenantTransaction,
} from '@registro/db';
import {
  checkRecoveryOptOut,
  isAdult,
  newId,
  type RecoveryOptOutCheck,
  type RecoveryOptOutDeclarer,
} from '@registro/domain';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { isAdmin, relationToStudent, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, conflict, forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { recoveryOptOutPolicyOf } from '../school-settings/criteria';

type Refusal = Extract<RecoveryOptOutCheck, { ok: false }>['reason'];

const REFUSALS: Record<Refusal, () => Error> = {
  scrutiny_open: () =>
    unprocessable('scrutiny_open', 'La dichiarazione segue lo scrutinio finale chiuso.'),
  guardian_required: () =>
    forbidden(
      'guardian_required',
      'La dichiarazione la presenta il genitore (o lo studente maggiorenne, se la scuola lo ammette).',
    ),
  already_declared: () =>
    conflict('already_exists', 'La dichiarazione per questa carenza è già stata presentata.'),
  declared_in_future: () =>
    badRequest('declared_in_future', 'La data della dichiarazione non può essere futura.'),
  declared_before_scrutiny: () =>
    badRequest('declared_before_scrutiny', 'La dichiarazione segue la chiusura dello scrutinio.'),
  declared_on_not_allowed: () =>
    badRequest(
      'declared_on_not_allowed',
      'La famiglia dichiara con la data di oggi: una data passata la registra solo la segreteria.',
    ),
  opt_out_deadline_passed: () =>
    unprocessable(
      'opt_out_deadline_passed',
      'Il termine fissato dalla scuola per la dichiarazione è scaduto.',
    ),
};

/** The standing declarations of not using the recovery course, by debt. */
export async function standingOptOuts(
  tx: TenantTransaction,
  debtIds: readonly string[],
): Promise<Map<string, typeof recoveryOptOuts.$inferSelect>> {
  if (debtIds.length === 0) return new Map();
  const rows = await tx
    .select()
    .from(recoveryOptOuts)
    .where(and(inArray(recoveryOptOuts.debtId, [...debtIds]), isNull(recoveryOptOuts.cancelledAt)));
  return new Map(rows.map((r) => [r.debtId, r]));
}

/**
 * The family declares, formally, that the student will not use the recovery course the school
 * organises for a debt (O.M. 92/2007, art. 7): the student still sits the recovery test. A
 * guardian who may act, the student of age if the school allows it, or the office recording a
 * declaration delivered on paper. An act: withdrawn by cancellation, never edited.
 */
@Injectable()
export class RecoveryOptOutService {
  constructor(private readonly actions: SchoolActions) {}

  declare(
    ctx: SchoolContext,
    debtId: string,
    input: DeclareRecoveryOptOut,
  ): Promise<CreatedResponse> {
    const id = newId('recoveryOptOut');
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select({ debt: scrutinyDebts, scrutiny: scrutinies, birthDate: students.birthDate })
        .from(scrutinyDebts)
        .innerJoin(scrutinies, eq(scrutinies.id, scrutinyDebts.scrutinyId))
        .innerJoin(students, eq(students.id, scrutinyDebts.studentId))
        .where(eq(scrutinyDebts.id, debtId));
      if (!row) throw notFound('debt_not_found', 'Carenza inesistente.');
      const today = todayInItaly();
      const declarer = await declarerOf(tx, ctx, row.debt.studentId, today);
      const declaredOn = input.declaredOn ?? today;
      const check = checkRecoveryOptOut(
        {
          declarer,
          studentIsAdult: isAdult(row.birthDate, today),
          declaredOn,
          today,
          scrutinyClosedOn: row.scrutiny.closedAt ? todayInItaly(row.scrutiny.closedAt) : null,
          alreadyDeclared: (await standingOptOuts(tx, [debtId])).has(debtId),
        },
        await recoveryOptOutPolicyOf(tx),
      );
      if (!check.ok) throw REFUSALS[check.reason]();
      await tx.insert(recoveryOptOuts).values({
        id,
        schoolId: ctx.schoolId,
        debtId,
        declaredOn,
        declarer,
        declaredBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'recovery_opt_out.create',
          targetId: id,
          details: { debtId, studentId: row.debt.studentId, declaredOn, declarer },
        },
      };
    });
  }

  /** Withdrawn by who declared it, or by the office: cancelled with a reason, kept. */
  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(recoveryOptOuts).where(eq(recoveryOptOuts.id, id));
      if (!row) throw notFound('recovery_opt_out_not_found', 'Dichiarazione inesistente.');
      if (!isAdmin(ctx) && row.declaredBy !== ctx.userId)
        throw forbidden(
          'not_your_declaration',
          'La dichiarazione la ritira chi l’ha presentata, o la segreteria.',
        );
      if (row.cancelledAt)
        throw unprocessable('opt_out_cancelled', 'La dichiarazione è già stata ritirata.');
      await tx
        .update(recoveryOptOuts)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(recoveryOptOuts.id, id));
      return {
        result: { id },
        record: {
          action: 'recovery_opt_out.cancel',
          targetId: id,
          details: { debtId: row.debtId, ...input },
        },
      };
    });
  }
}

/** Who declares: the office, a guardian who may act, the student; a teacher never. */
async function declarerOf(
  tx: TenantTransaction,
  ctx: SchoolContext,
  studentId: string,
  today: string,
): Promise<RecoveryOptOutDeclarer> {
  const relation = await relationToStudent(tx, ctx, studentId, today);
  if (relation === 'admin') return 'office';
  if (relation === 'guardian') return 'guardian';
  if (relation === 'self') return 'student';
  throw forbidden('not_your_student', 'La dichiarazione la presenta la famiglia dello studente.');
}
