import { Injectable } from '@nestjs/common';
import type {
  AppointmentReport,
  CancelRequest,
  CreatedResponse,
  PayReports,
  Payroll,
  ReviewReport,
  SubmitReport,
  SuggestedReport,
} from '@registro/contracts';
import {
  appointmentReports,
  compensationFunds,
  compensationLines,
  hourBankEntries,
  pctoActivities,
  staffAppointments,
  staffAvailability,
  substitutions,
  supportCourses,
  supportSessions,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  amountDue,
  grossStateCents,
  isExtraCoverHour,
  knownReportSources,
  newId,
  type RegisterActivity,
  type ReportProblem,
  type ReportSource,
  reportProblem,
  reportState,
  type SupportCourseKind,
  suggestReport,
  toCsv,
} from '@registro/domain';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte } from 'drizzle-orm';
import { hasCapability, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, conflict, forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { reportHourRoundingOf } from '../school-settings/criteria';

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

  /**
   * The report the register proposes for an appointment (COMP-4): what it knows the person did
   * from the start of the appointment to its end (or today), of the kinds the line pays as the
   * school chose them, in whole hours by the school's rounding. For the person, who corrects it,
   * and for who reviews and pays it.
   */
  suggested(ctx: SchoolContext, appointmentId: string): Promise<SuggestedReport> {
    return this.actions.read(ctx, async (tx) => {
      const [row] = await tx
        .select({ a: staffAppointments, reportSources: compensationLines.reportSources })
        .from(staffAppointments)
        .innerJoin(compensationLines, eq(compensationLines.id, staffAppointments.lineId))
        .where(eq(staffAppointments.id, appointmentId));
      const reviewer =
        hasCapability(ctx, 'appointments.issue') || hasCapability(ctx, 'compensation.manage');
      if (!row || (row.a.userId !== ctx.userId && !reviewer))
        throw notFound('appointment_not_found', 'Nomina inesistente.');
      const { a } = row;
      const sources = knownReportSources(row.reportSources);
      const hourRounding = await reportHourRoundingOf(tx);
      const today = todayInItaly();
      const period = { startsOn: a.startsOn, endsOn: a.endsOn < today ? a.endsOn : today };
      const activities =
        sources.length > 0 && period.startsOn <= period.endsOn
          ? await registerActivities(tx, a.userId, sources, period)
          : [];
      const s = suggestReport({
        sources,
        period,
        activities,
        rounding: hourRounding,
        appointedHours: a.basis === 'hourly' ? a.hours : null,
      });
      return {
        sources,
        hourRounding,
        from: period.startsOn,
        to: period.endsOn,
        hours: a.basis === 'hourly' ? s.hours : null,
        minutes: s.minutes,
        overAppointed: s.overAppointed,
        lines: s.groups,
        activities: s.groups
          .map((g) => `${g.label}: ${g.dates.map(shortDate).join(', ')} (${duration(g.minutes)})`)
          .join('\n'),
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

const SOURCE_LABELS: Record<ReportSource, string> = {
  recovery_course: 'Corso di recupero',
  help_desk: 'Sportello',
  enrichment: 'Corso di potenziamento',
  pcto_tutoring: 'PCTO, tutor',
  cover_extra_hours: 'Ore eccedenti di supplenza',
};

/** «12/10/2026». */
const shortDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** «3 ore», «1 ora e 30 minuti», «45 minuti». */
function duration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hours = h === 0 ? '' : h === 1 ? '1 ora' : `${h} ore`;
  const mins = m === 0 ? '' : `${m} minut${m === 1 ? 'o' : 'i'}`;
  return [hours, mins].filter(Boolean).join(' e ') || '0 minuti';
}

/**
 * What the register knows `userId` did in the period, of the given kinds: the meetings held of
 * their support courses, the PCTO activities they recorded as school tutor (once per activity, not
 * per student), their hours of cover beyond the timetable (an hour each).
 */
async function registerActivities(
  tx: TenantTransaction,
  userId: string,
  sources: readonly ReportSource[],
  period: { startsOn: string; endsOn: string },
): Promise<RegisterActivity[]> {
  const out: RegisterActivity[] = [];
  const courseKinds = sources.filter(
    (s): s is SupportCourseKind & ReportSource =>
      s === 'recovery_course' || s === 'help_desk' || s === 'enrichment',
  );
  if (courseKinds.length > 0) {
    const sessions = await tx
      .select({
        kind: supportCourses.kind,
        title: supportCourses.title,
        date: supportSessions.date,
        minutes: supportSessions.durationMinutes,
      })
      .from(supportSessions)
      .innerJoin(supportCourses, eq(supportCourses.id, supportSessions.courseId))
      .where(
        and(
          eq(supportCourses.teacherId, userId),
          inArray(supportCourses.kind, courseKinds),
          isNull(supportSessions.cancelledAt),
          gte(supportSessions.date, period.startsOn),
          lte(supportSessions.date, period.endsOn),
        ),
      );
    for (const s of sessions)
      out.push({
        source: s.kind,
        label: `${SOURCE_LABELS[s.kind]} «${s.title}»`,
        date: s.date,
        minutes: s.minutes,
      });
  }
  if (sources.includes('pcto_tutoring')) {
    const rows = await tx
      .select({
        activity: pctoActivities.activity,
        startsOn: pctoActivities.startsOn,
        endsOn: pctoActivities.endsOn,
        minutes: pctoActivities.minutes,
      })
      .from(pctoActivities)
      .where(
        and(
          eq(pctoActivities.recordedBy, userId),
          isNull(pctoActivities.cancelledAt),
          gte(pctoActivities.startsOn, period.startsOn),
          lte(pctoActivities.startsOn, period.endsOn),
        ),
      );
    // The same activity recorded for each student of a group counts once, with its longest hours.
    const once = new Map<string, (typeof rows)[number]>();
    for (const r of rows) {
      const key = `${r.activity.trim()}|${r.startsOn}|${r.endsOn}`;
      const seen = once.get(key);
      if (!seen || seen.minutes < r.minutes) once.set(key, r);
    }
    for (const r of once.values())
      out.push({
        source: 'pcto_tutoring',
        label: `${SOURCE_LABELS.pcto_tutoring}: ${r.activity.trim()}`,
        date: r.startsOn,
        minutes: r.minutes,
      });
  }
  if (sources.includes('cover_extra_hours')) {
    const covers = await tx
      .select({ id: substitutions.id, date: substitutions.date, slot: substitutions.slot })
      .from(substitutions)
      .where(
        and(
          eq(substitutions.substituteId, userId),
          eq(substitutions.kind, 'cover'),
          isNull(substitutions.cancelledAt),
          gte(substitutions.date, period.startsOn),
          lte(substitutions.date, period.endsOn),
        ),
      );
    if (covers.length > 0) {
      const recovered = new Set(
        (
          await tx
            .select({ substitutionId: hourBankEntries.substitutionId })
            .from(hourBankEntries)
            .where(
              and(
                inArray(
                  hourBankEntries.substitutionId,
                  covers.map((c) => c.id),
                ),
                eq(hourBankEntries.kind, 'recovered'),
                isNull(hourBankEntries.cancelledAt),
              ),
            )
        ).map((r) => r.substitutionId),
      );
      const disposal = await tx
        .select({
          weekday: staffAvailability.weekday,
          slot: staffAvailability.slot,
          validFrom: staffAvailability.validFrom,
          validTo: staffAvailability.validTo,
        })
        .from(staffAvailability)
        .where(and(eq(staffAvailability.teacherId, userId), isNull(staffAvailability.cancelledAt)));
      for (const c of covers)
        if (isExtraCoverHour({ ...c, recovered: recovered.has(c.id) }, disposal))
          out.push({
            source: 'cover_extra_hours',
            label: SOURCE_LABELS.cover_extra_hours,
            date: c.date,
            minutes: 60,
          });
    }
  }
  return out;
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
