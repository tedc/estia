import { Injectable } from '@nestjs/common';
import type {
  AppointmentReport,
  CancelRequest,
  CreatedResponse,
  PayReports,
  Payroll,
  ReviewReport,
  SubmitReport,
} from '@registro/contracts';
import {
  appointmentReports,
  compensationFunds,
  compensationLines,
  staffAppointments,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  amountDue,
  grossStateCents,
  newId,
  type ReportProblem,
  reportProblem,
  reportState,
  toCsv,
} from '@registro/domain';
import { and, asc, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { hasCapability, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, conflict, forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

const REPORT_PROBLEMS: Record<ReportProblem, string> = {
  not_accepted: 'Si rendiconta una nomina accettata e non revocata.',
  not_started: 'L’incarico non è ancora cominciato.',
  hours_required: 'Indica le ore svolte.',
  hours_not_allowed: 'Per un compenso forfettario non si indicano le ore.',
};

type ReportRow = typeof appointmentReports.$inferSelect;

/** A report as the API shows it. */
export function reportView(r: ReportRow): AppointmentReport {
  return {
    id: r.id,
    hoursDone: r.hoursDone,
    activities: r.activities,
    dueCents: r.dueCents,
    state: reportState(r),
    submittedAt: r.createdAt.toISOString(),
    approvedCents: r.approvedCents,
    reviewNote: r.reviewNote,
    paidOn: r.paidOn,
    paymentReference: r.paymentReference,
  };
}

/** The latest report not withdrawn of each appointment. */
export async function latestReports(
  tx: TenantTransaction,
  appointmentIds: string[],
): Promise<Map<string, ReportRow>> {
  if (appointmentIds.length === 0) return new Map();
  const rows = await tx
    .select()
    .from(appointmentReports)
    .where(
      and(
        inArray(appointmentReports.appointmentId, appointmentIds),
        isNull(appointmentReports.cancelledAt),
      ),
    )
    .orderBy(asc(appointmentReports.createdAt));
  return new Map(rows.map((r) => [r.appointmentId, r]));
}

/**
 * The settlement of the appointments (rendiconto e liquidazione): the person reports the
 * activities done, the principal approves an amount up to what is due or rejects with a note, the
 * DSGA records the payment of the approved ones and reads the prospect by person and line.
 */
@Injectable()
export class ReportsService {
  constructor(private readonly actions: SchoolActions) {}

  submit(ctx: SchoolContext, appointmentId: string, input: SubmitReport): Promise<CreatedResponse> {
    const id = newId('appointmentReport');
    return this.actions.write(ctx, async (tx) => {
      const [a] = await tx
        .select()
        .from(staffAppointments)
        .where(eq(staffAppointments.id, appointmentId));
      if (!a || a.userId !== ctx.userId)
        throw notFound('appointment_not_found', 'Nomina inesistente.');
      const hoursDone = input.hoursDone ?? null;
      const problem = reportProblem({
        status: a.status,
        cancelled: a.cancelledAt !== null,
        startsOn: a.startsOn,
        today: todayInItaly(),
        basis: a.basis,
        hoursDone,
      });
      if (problem)
        throw (
          problem === 'hours_required' || problem === 'hours_not_allowed'
            ? badRequest
            : unprocessable
        )(problem, REPORT_PROBLEMS[problem]);
      const live = (await latestReports(tx, [appointmentId])).get(appointmentId);
      if (live && reportState(live) !== 'rejected')
        throw conflict('already_reported', 'Hai già rendicontato questa nomina.');
      const dueCents = amountDue({ ...a, hoursDone });
      await tx.insert(appointmentReports).values({
        id,
        schoolId: ctx.schoolId,
        appointmentId,
        hoursDone,
        activities: input.activities,
        dueCents,
        submittedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'appointment_report.submit',
          targetId: id,
          details: { appointmentId, hoursDone, dueCents },
        },
      };
    });
  }

  /** The person withdraws a report not yet reviewed, to write it again. */
  withdraw(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const r = await report(tx, id);
      if (r.submittedBy !== ctx.userId)
        throw notFound('report_not_found', 'Rendiconto inesistente.');
      if (r.cancelledAt) throw unprocessable('already_cancelled', 'Il rendiconto è già ritirato.');
      if (r.reviewedAt)
        throw unprocessable('already_reviewed', 'Il rendiconto è già stato verificato.');
      await tx
        .update(appointmentReports)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(appointmentReports.id, id));
      return {
        result: { id },
        record: { action: 'appointment_report.withdraw', targetId: id, details: {} },
      };
    });
  }

  review(ctx: SchoolContext, id: string, input: ReviewReport): Promise<CreatedResponse> {
    if (!hasCapability(ctx, 'appointments.issue'))
      throw forbidden('role_required', 'I rendiconti li verifica il dirigente scolastico.');
    return this.actions.write(ctx, async (tx) => {
      const r = await report(tx, id);
      if (r.cancelledAt) throw unprocessable('report_withdrawn', 'Il rendiconto è stato ritirato.');
      if (r.reviewedAt)
        throw unprocessable('already_reviewed', 'Il rendiconto è già stato verificato.');
      const approvedCents =
        input.decision === 'approve' ? (input.approvedCents ?? r.dueCents) : null;
      if (approvedCents !== null && approvedCents > r.dueCents)
        throw badRequest('over_due', 'Non si approva più di quanto spetta per le ore svolte.');
      await tx
        .update(appointmentReports)
        .set({
          reviewedBy: ctx.userId,
          reviewedAt: new Date(),
          approvedCents,
          reviewNote: input.note || null,
        })
        .where(eq(appointmentReports.id, id));
      return {
        result: { id },
        record: {
          action: 'appointment_report.review',
          targetId: id,
          details: { decision: input.decision, approvedCents },
        },
      };
    });
  }

  /** The payment of approved reports, all with the same date and reference. */
  pay(ctx: SchoolContext, input: PayReports): Promise<{ ids: string[] }> {
    requirePayments(ctx);
    const ids = [...new Set(input.reportIds)];
    return this.actions.write(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(appointmentReports)
        .where(inArray(appointmentReports.id, ids))
        .for('update');
      if (rows.length !== ids.length) throw notFound('report_not_found', 'Rendiconto inesistente.');
      for (const r of rows)
        if (r.cancelledAt || reportState(r) !== 'approved')
          throw unprocessable(
            'not_payable',
            'Si pagano solo i rendiconti approvati e non ancora pagati.',
          );
      await tx
        .update(appointmentReports)
        .set({
          paidOn: input.paidOn,
          paidBy: ctx.userId,
          paymentReference: input.paymentReference || null,
        })
        .where(inArray(appointmentReports.id, ids));
      return {
        result: { ids },
        record: {
          action: 'appointment_report.pay',
          targetId: ids[0] ?? '',
          details: {
            reports: ids,
            paidOn: input.paidOn,
            paymentReference: input.paymentReference ?? null,
          },
        },
      };
    });
  }

  /** Approved reports of a year by person and line, paid or to pay: the prospect for the payroll. */
  payroll(ctx: SchoolContext, schoolYearId: string): Promise<Payroll> {
    requirePayments(ctx);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({
          r: appointmentReports,
          userId: staffAppointments.userId,
          displayName: users.displayName,
          appointmentTitle: staffAppointments.title,
          lineTitle: compensationLines.title,
          fundTitle: compensationFunds.title,
          fundKind: compensationFunds.kind,
        })
        .from(appointmentReports)
        .innerJoin(staffAppointments, eq(staffAppointments.id, appointmentReports.appointmentId))
        .innerJoin(users, eq(users.id, staffAppointments.userId))
        .innerJoin(compensationLines, eq(compensationLines.id, staffAppointments.lineId))
        .innerJoin(compensationFunds, eq(compensationFunds.id, compensationLines.fundId))
        .where(
          and(
            eq(staffAppointments.schoolYearId, schoolYearId),
            isNull(appointmentReports.cancelledAt),
            isNotNull(appointmentReports.approvedCents),
          ),
        )
        .orderBy(asc(users.displayName), desc(appointmentReports.createdAt));
      return rows.map(({ r, ...rest }) => ({
        reportId: r.id,
        ...rest,
        approvedCents: r.approvedCents ?? 0,
        approvedStateCents: grossStateCents(r.approvedCents ?? 0),
        paidOn: r.paidOn,
        paymentReference: r.paymentReference,
      }));
    });
  }
}

const euroCsv = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

/** The payroll prospect as CSV (semicolons, amounts with a decimal comma), for a spreadsheet. */
export function payrollCsv(rows: Payroll): string {
  return toCsv([
    [
      'Persona',
      'Nomina',
      'Voce',
      'Assegnazione',
      'Lordo dipendente',
      'Lordo Stato',
      'Pagato il',
      'Riferimento',
    ],
    ...rows.map((r) => [
      r.displayName,
      r.appointmentTitle,
      r.lineTitle,
      r.fundTitle,
      euroCsv(r.approvedCents),
      euroCsv(r.approvedStateCents),
      r.paidOn,
      r.paymentReference,
    ]),
  ]);
}

function requirePayments(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'compensation.manage'))
    throw forbidden('role_required', 'I compensi li liquida il DSGA.');
}

async function report(tx: TenantTransaction, id: string) {
  const [r] = await tx.select().from(appointmentReports).where(eq(appointmentReports.id, id));
  if (!r) throw notFound('report_not_found', 'Rendiconto inesistente.');
  return r;
}
