import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CompensationBudget,
  CreateCompensationFund,
  CreateCompensationLine,
  CreateCompensationVariation,
  CreatedResponse,
  SetLineReportSources,
} from '@registro/contracts';
import {
  compensationFunds,
  compensationLines,
  compensationVariations,
  schoolYears,
  staffAppointments,
  type TenantTransaction,
} from '@registro/db';
import {
  appointmentWeight,
  CCNL_HOURLY_RATES_CENTS,
  fundBalance,
  grossStateCents,
  knownReportSources,
  type LineProblem,
  lineAmount,
  MOF_FUND_KINDS,
  newId,
  STATE_GROSS_FACTOR_THOUSANDTHS,
  withinBudget,
} from '@registro/domain';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { hasCapability } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { promisedOn } from './appointments.service';
import { latestReports } from './reports.service';

const LINE_PROBLEMS: Record<LineProblem, string> = {
  hours_required: 'Indica le ore.',
  rate_required: 'Indica la tariffa oraria.',
  amount_required: 'Indica l’importo forfettario.',
  mixed_basis: 'Indica le ore con la tariffa oppure un forfait, non entrambi.',
};

const RATE_LABELS: Record<keyof typeof CCNL_HOURLY_RATES_CENTS, string> = {
  teacher_teaching: 'Docente, ore di insegnamento',
  teacher_other: 'Docente, ore non di insegnamento',
  teacher_recovery_course: 'Docente, corsi di recupero',
  dsga: 'DSGA e funzionari, ore diurne',
  admin_assistant: 'Assistente amministrativo, ore diurne',
  technical_assistant: 'Assistente tecnico, ore diurne',
  school_assistant: 'Collaboratore o operatore scolastico, ore diurne',
};

const euro = (cents: number) =>
  (cents / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });

/**
 * The budget of the accessory compensation (MOF) of a school year: allocations, motivated
 * variations and the lines of the integrative bargaining. The budget is never exceeded: a line
 * or a cut beyond what is available is refused until a variation makes room.
 */
@Injectable()
export class CompensationService {
  constructor(private readonly actions: SchoolActions) {}

  createFund(ctx: SchoolContext, input: CreateCompensationFund): Promise<CreatedResponse> {
    requireCompensation(ctx);
    const id = newId('compensationFund');
    return this.actions.write(ctx, async (tx) => {
      const [year] = await tx
        .select({ id: schoolYears.id })
        .from(schoolYears)
        .where(eq(schoolYears.id, input.schoolYearId));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      await tx.insert(compensationFunds).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: input.schoolYearId,
        kind: input.kind,
        title: input.title,
        amountCents: input.amountCents,
        reference: input.reference || null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'compensation_fund.create',
          targetId: id,
          details: { kind: input.kind, amountCents: input.amountCents },
        },
      };
    });
  }

  /** Only an allocation not yet split: its lines are cancelled first. */
  cancelFund(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireCompensation(ctx);
    return this.actions.write(ctx, async (tx) => {
      const fund = await lockFund(tx, id);
      if (fund.cancelledAt)
        throw unprocessable('already_cancelled', 'L’assegnazione è già stata annullata.');
      const lines = await activeLines(tx, [id]);
      if (lines.length > 0)
        throw unprocessable(
          'fund_has_lines',
          'L’assegnazione è già ripartita: annulla prima le voci della contrattazione.',
        );
      await tx
        .update(compensationFunds)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(compensationFunds.id, id));
      return {
        result: { id },
        record: { action: 'compensation_fund.cancel', targetId: id, details: input },
      };
    });
  }

  createVariation(
    ctx: SchoolContext,
    fundId: string,
    input: CreateCompensationVariation,
  ): Promise<CreatedResponse> {
    requireCompensation(ctx);
    const id = newId('compensationVariation');
    return this.actions.write(ctx, async (tx) => {
      const fund = await lockFund(tx, fundId);
      if (fund.cancelledAt)
        throw unprocessable('fund_cancelled', 'L’assegnazione è stata annullata.');
      checkBudget(await balanceOf(tx, fund), { budgetDeltaCents: input.deltaCents });
      await tx.insert(compensationVariations).values({
        id,
        schoolId: ctx.schoolId,
        fundId,
        deltaCents: input.deltaCents,
        reason: input.reason,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'compensation_variation.create',
          targetId: id,
          details: { fundId, deltaCents: input.deltaCents, reason: input.reason },
        },
      };
    });
  }

  cancelVariation(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireCompensation(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [variation] = await tx
        .select()
        .from(compensationVariations)
        .where(eq(compensationVariations.id, id));
      if (!variation) throw notFound('variation_not_found', 'Variazione inesistente.');
      const fund = await lockFund(tx, variation.fundId);
      if (variation.cancelledAt)
        throw unprocessable('already_cancelled', 'La variazione è già stata annullata.');
      checkBudget(await balanceOf(tx, fund), { budgetDeltaCents: -variation.deltaCents });
      await tx
        .update(compensationVariations)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(compensationVariations.id, id));
      return {
        result: { id },
        record: { action: 'compensation_variation.cancel', targetId: id, details: input },
      };
    });
  }

  createLine(
    ctx: SchoolContext,
    fundId: string,
    input: CreateCompensationLine,
  ): Promise<CreatedResponse> {
    requireCompensation(ctx);
    const amount = lineAmount({
      basis: input.basis,
      hours: input.hours ?? null,
      hourlyRateCents: input.hourlyRateCents ?? null,
      lumpSumCents: input.lumpSumCents ?? null,
    });
    if (!amount.ok) throw badRequest(amount.problem, LINE_PROBLEMS[amount.problem]);
    const id = newId('compensationLine');
    return this.actions.write(ctx, async (tx) => {
      const fund = await lockFund(tx, fundId);
      if (fund.cancelledAt)
        throw unprocessable('fund_cancelled', 'L’assegnazione è stata annullata.');
      checkBudget(await balanceOf(tx, fund), { addCents: amount.amountCents });
      await tx.insert(compensationLines).values({
        id,
        schoolId: ctx.schoolId,
        fundId,
        title: input.title,
        basis: input.basis,
        hours: input.hours ?? null,
        hourlyRateCents: input.hourlyRateCents ?? null,
        amountCents: amount.amountCents,
        reportSources: knownReportSources(input.reportSources ?? []),
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'compensation_line.create',
          targetId: id,
          details: { fundId, title: input.title, amountCents: amount.amountCents },
        },
      };
    });
  }

  /**
   * What the register knows that a line pays (COMP-4), as the school decided in its bargaining:
   * a setting of the line, changed in place (the change is in audit_log with the old value).
   */
  setLineReportSources(
    ctx: SchoolContext,
    id: string,
    input: SetLineReportSources,
  ): Promise<CreatedResponse> {
    requireCompensation(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [line] = await tx.select().from(compensationLines).where(eq(compensationLines.id, id));
      if (!line) throw notFound('line_not_found', 'Voce inesistente.');
      if (line.cancelledAt) throw unprocessable('line_cancelled', 'La voce è stata annullata.');
      const reportSources = knownReportSources(input.reportSources);
      await tx.update(compensationLines).set({ reportSources }).where(eq(compensationLines.id, id));
      return {
        result: { id },
        record: {
          action: 'compensation_line.report_sources',
          targetId: id,
          details: { before: knownReportSources(line.reportSources), after: reportSources },
        },
      };
    });
  }

  cancelLine(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireCompensation(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [line] = await tx.select().from(compensationLines).where(eq(compensationLines.id, id));
      if (!line) throw notFound('line_not_found', 'Voce inesistente.');
      if (line.cancelledAt)
        throw unprocessable('already_cancelled', 'La voce è già stata annullata.');
      if ((await promisedOn(tx, id)) > 0)
        throw unprocessable(
          'line_has_appointments',
          'Sulla voce ci sono nomine in corso o accettate: revocale prima.',
        );
      await tx
        .update(compensationLines)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(compensationLines.id, id));
      return {
        result: { id },
        record: { action: 'compensation_line.cancel', targetId: id, details: input },
      };
    });
  }

  budget(ctx: SchoolContext, schoolYearId: string): Promise<CompensationBudget> {
    requireCompensation(ctx);
    return this.actions.read(ctx, async (tx) => {
      const [year] = await tx
        .select({ id: schoolYears.id })
        .from(schoolYears)
        .where(eq(schoolYears.id, schoolYearId));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      const funds = await tx
        .select()
        .from(compensationFunds)
        .where(
          and(
            eq(compensationFunds.schoolYearId, schoolYearId),
            isNull(compensationFunds.cancelledAt),
          ),
        )
        .orderBy(asc(compensationFunds.createdAt));
      const kindOrder = (k: string) => MOF_FUND_KINDS.indexOf(k as never);
      funds.sort((x, y) => kindOrder(x.kind) - kindOrder(y.kind));
      const ids = funds.map((f) => f.id);
      const variations =
        ids.length === 0
          ? []
          : await tx
              .select()
              .from(compensationVariations)
              .where(inArray(compensationVariations.fundId, ids))
              .orderBy(asc(compensationVariations.createdAt));
      const lines =
        ids.length === 0
          ? []
          : await tx
              .select()
              .from(compensationLines)
              .where(inArray(compensationLines.fundId, ids))
              .orderBy(asc(compensationLines.createdAt));

      const lineIds = lines.map((l) => l.id);
      const appointments =
        lineIds.length === 0
          ? []
          : await tx
              .select({
                lineId: staffAppointments.lineId,
                amountCents: staffAppointments.amountCents,
                status: staffAppointments.status,
                cancelledAt: staffAppointments.cancelledAt,
              })
              .from(staffAppointments)
              .where(inArray(staffAppointments.lineId, lineIds));
      const appointmentIds =
        lineIds.length === 0
          ? []
          : await tx
              .select({ id: staffAppointments.id, lineId: staffAppointments.lineId })
              .from(staffAppointments)
              .where(inArray(staffAppointments.lineId, lineIds));
      const reports = await latestReports(
        tx,
        appointmentIds.map((a) => a.id),
      );
      const paid = (lineId: string) =>
        appointmentIds
          .filter((a) => a.lineId === lineId)
          .reduce((s, a) => {
            const r = reports.get(a.id);
            return s + (r?.paidOn ? (r.approvedCents ?? 0) : 0);
          }, 0);
      const held = (lineId: string, what: 'promised' | 'committed') =>
        appointments
          .filter(
            (a) =>
              a.lineId === lineId &&
              appointmentWeight({ status: a.status, cancelled: a.cancelledAt !== null })[what],
          )
          .reduce((s, a) => s + a.amountCents, 0);

      const rows = funds.map((f) => {
        const vs = variations.filter((v) => v.fundId === f.id);
        const ls = lines.filter((l) => l.fundId === f.id);
        const balance = fundBalance({
          amountCents: f.amountCents,
          variationsCents: vs.filter((v) => !v.cancelledAt).map((v) => v.deltaCents),
          linesCents: ls.filter((l) => !l.cancelledAt).map((l) => l.amountCents),
        });
        return {
          id: f.id,
          kind: f.kind,
          title: f.title,
          reference: f.reference,
          amountCents: f.amountCents,
          ...balance,
          budgetStateCents: grossStateCents(balance.budgetCents),
          committedCents: ls
            .filter((l) => !l.cancelledAt)
            .reduce((s, l) => s + held(l.id, 'committed'), 0),
          paidCents: ls.reduce((s, l) => s + paid(l.id), 0),
          variations: vs.map((v) => ({
            id: v.id,
            deltaCents: v.deltaCents,
            reason: v.reason,
            createdAt: v.createdAt.toISOString(),
            cancelled: v.cancelledAt !== null,
          })),
          lines: ls.map((l) => ({
            id: l.id,
            title: l.title,
            basis: l.basis,
            hours: l.hours,
            hourlyRateCents: l.hourlyRateCents,
            amountCents: l.amountCents,
            amountStateCents: grossStateCents(l.amountCents),
            promisedCents: held(l.id, 'promised'),
            committedCents: held(l.id, 'committed'),
            paidCents: paid(l.id),
            reportSources: knownReportSources(l.reportSources),
            cancelled: l.cancelledAt !== null,
          })),
        };
      });
      const sum = (pick: (r: (typeof rows)[number]) => number) =>
        rows.reduce((s, r) => s + pick(r), 0);
      const budgetCents = sum((r) => r.budgetCents);
      return {
        schoolYearId,
        ccnlRates: Object.entries(CCNL_HOURLY_RATES_CENTS).map(([key, cents]) => ({
          key,
          label: RATE_LABELS[key as keyof typeof RATE_LABELS],
          cents,
        })),
        stateGrossFactorThousandths: STATE_GROSS_FACTOR_THOUSANDTHS,
        totals: {
          budgetCents,
          budgetStateCents: grossStateCents(budgetCents),
          distributedCents: sum((r) => r.distributedCents),
          availableCents: sum((r) => r.availableCents),
          committedCents: sum((r) => r.committedCents),
          paidCents: sum((r) => r.paidCents),
        },
        funds: rows,
      };
    });
  }
}

function requireCompensation(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'compensation.manage'))
    throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
}

/** The allocation, locked so that two lines written together cannot overrun it. */
async function lockFund(tx: TenantTransaction, id: string) {
  const [fund] = await tx
    .select()
    .from(compensationFunds)
    .where(eq(compensationFunds.id, id))
    .for('update');
  if (!fund) throw notFound('fund_not_found', 'Assegnazione inesistente.');
  return fund;
}

function activeLines(tx: TenantTransaction, fundIds: string[]) {
  return tx
    .select({ amountCents: compensationLines.amountCents })
    .from(compensationLines)
    .where(and(inArray(compensationLines.fundId, fundIds), isNull(compensationLines.cancelledAt)));
}

async function balanceOf(tx: TenantTransaction, fund: { id: string; amountCents: number }) {
  const variations = await tx
    .select({ deltaCents: compensationVariations.deltaCents })
    .from(compensationVariations)
    .where(
      and(eq(compensationVariations.fundId, fund.id), isNull(compensationVariations.cancelledAt)),
    );
  const lines = await activeLines(tx, [fund.id]);
  return fundBalance({
    amountCents: fund.amountCents,
    variationsCents: variations.map((v) => v.deltaCents),
    linesCents: lines.map((l) => l.amountCents),
  });
}

function checkBudget(
  balance: { budgetCents: number; distributedCents: number },
  change: { addCents?: number; budgetDeltaCents?: number },
) {
  const check = withinBudget(balance, change);
  if (check.ok) return;
  if (check.reason === 'negative_budget')
    throw unprocessable(
      'negative_budget',
      'Con questa variazione l’assegnazione scenderebbe sotto zero.',
    );
  throw unprocessable(
    'over_budget',
    `Supera il budget: restano ${euro(Math.max(0, check.availableCents))}. Registra prima una variazione motivata.`,
  );
}
