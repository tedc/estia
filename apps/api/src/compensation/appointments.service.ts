import { Injectable } from '@nestjs/common';
import type {
  Appointment,
  CancelRequest,
  CreatedResponse,
  DeclineAppointment,
  IssueAppointments,
} from '@registro/contracts';
import {
  compensationFunds,
  compensationLines,
  protocolEntries,
  schoolYears,
  staffAppointments,
  staffAssignments,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  type AppointmentAnswerProblem,
  type AppointmentIssueProblem,
  appointmentAnswerProblem,
  appointmentIssueProblem,
  type LineProblem,
  lineAmount,
  newId,
  protocolSignature,
  staffAssignmentProblem,
} from '@registro/domain';
import { and, desc, eq, inArray, isNull, ne } from 'drizzle-orm';
import { hasCapability, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { notify } from '../common/notify';
import { isStaffMember } from '../organization/organization.service';
import { registerProtocolEntry } from '../protocol/register';
import { titolarioClass } from '../protocol/titolario';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { fileForStaff } from '../staff-records/personal-file';
import { latestReports, reportView } from './reports.service';

/** Titolario: VII.6 «Incarichi, valutazione e disciplina». */
const APPOINTMENT_CLASS_CODE = 'VII.6';

const ISSUE_PROBLEMS: Record<AppointmentIssueProblem | LineProblem, string> = {
  dates_out_of_order: 'La fine dell’incarico viene prima dell’inizio.',
  deadline_past: 'La scadenza per rispondere è già passata.',
  deadline_after_end: 'La scadenza per rispondere viene dopo la fine dell’incarico.',
  over_line: 'Le nomine supererebbero l’importo della voce: aumentala o riduci il compenso.',
  hours_required: 'Indica le ore.',
  rate_required: 'Indica la tariffa oraria.',
  amount_required: 'Indica l’importo forfettario.',
  mixed_basis: 'Indica le ore con la tariffa oppure un forfait, non entrambi.',
};

const ANSWER_PROBLEMS: Record<AppointmentAnswerProblem, string> = {
  not_yours: 'La nomina è di un’altra persona.',
  already_answered: 'Hai già risposto a questa nomina.',
  cancelled: 'La nomina è stata revocata.',
  expired: 'La scadenza per rispondere è passata: chiedi alla segreteria.',
};

/**
 * Appointments (nomine) on the MOF budget. The principal issues them on a line of the bargaining,
 * all alike for several people; each is protocolled (outgoing, reserved to the person) and
 * notified. The person accepts it, which commits the budget and adds the assignment to the
 * organigram, or declines it with a reason, once, by the deadline.
 */
@Injectable()
export class AppointmentsService {
  constructor(private readonly actions: SchoolActions) {}

  issue(
    ctx: SchoolContext,
    input: IssueAppointments,
  ): Promise<{ ids: string[]; protocolSignatures: string[] }> {
    if (!hasCapability(ctx, 'appointments.issue'))
      throw forbidden('role_required', 'Le nomine le firma il dirigente scolastico.');
    const amount = lineAmount({
      basis: input.basis,
      hours: input.hours ?? null,
      hourlyRateCents: input.hourlyRateCents ?? null,
      lumpSumCents: input.lumpSumCents ?? null,
    });
    if (!amount.ok) throw badRequest(amount.problem, ISSUE_PROBLEMS[amount.problem]);
    const userIds = [...new Set(input.userIds)];
    return this.actions.write(ctx, async (tx) => {
      // The line is locked: two batches issued together cannot promise it twice.
      const [line] = await tx
        .select({
          id: compensationLines.id,
          title: compensationLines.title,
          amountCents: compensationLines.amountCents,
          cancelledAt: compensationLines.cancelledAt,
          fundCancelledAt: compensationFunds.cancelledAt,
          schoolYearId: compensationFunds.schoolYearId,
        })
        .from(compensationLines)
        .innerJoin(compensationFunds, eq(compensationFunds.id, compensationLines.fundId))
        .where(eq(compensationLines.id, input.lineId))
        .for('update', { of: compensationLines });
      if (!line) throw notFound('line_not_found', 'Voce inesistente.');
      if (line.cancelledAt || line.fundCancelledAt)
        throw unprocessable('line_cancelled', 'La voce del budget è stata annullata.');
      const [year] = await tx
        .select({ startsOn: schoolYears.startsOn, endsOn: schoolYears.endsOn })
        .from(schoolYears)
        .where(eq(schoolYears.id, line.schoolYearId));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      if (input.assignmentKind) {
        const place = staffAssignmentProblem({
          kind: input.assignmentKind,
          classGroupId: null,
          campusId: null,
          startsOn: input.startsOn,
          endsOn: input.endsOn,
          year,
        });
        if (place === 'campus_required' || place === 'class_required')
          throw badRequest(
            'assignment_needs_place',
            'Questo incarico vuole una classe o un plesso: registralo dall’organigramma.',
          );
        if (place)
          throw badRequest(
            place,
            place === 'outside_school_year'
              ? 'Le date dell’incarico devono cadere nell’anno scolastico.'
              : 'La fine dell’incarico viene prima dell’inizio.',
          );
      }
      const problem = appointmentIssueProblem({
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        respondBy: input.respondBy,
        today: todayInItaly(),
        amountCents: amount.amountCents,
        count: userIds.length,
        line: { amountCents: line.amountCents, promisedCents: await promisedOn(tx, line.id) },
      });
      if (problem)
        throw (problem === 'over_line' ? unprocessable : badRequest)(
          problem,
          ISSUE_PROBLEMS[problem],
        );
      const people = await tx
        .select({ id: users.id, displayName: users.displayName })
        .from(users)
        .where(inArray(users.id, userIds));
      for (const userId of userIds)
        if (!(await isStaffMember(tx, userId, input.startsOn)))
          throw badRequest('not_a_staff_member', 'Una persona non fa parte del personale.');

      const classId = await titolarioClass(
        tx,
        ctx,
        APPOINTMENT_CLASS_CODE,
        'Incarichi, valutazione e disciplina',
      );
      const ids: string[] = [];
      const signatures: string[] = [];
      for (const userId of userIds) {
        const id = newId('staffAppointment');
        const protocol = await registerProtocolEntry(tx, ctx, {
          direction: 'outgoing',
          correspondent: people.find((p) => p.id === userId)?.displayName ?? 'Personale',
          subject: `Nomina: ${input.title}`,
          classId,
          reserved: true,
          reservedFor: [userId],
        });
        await tx.insert(staffAppointments).values({
          id,
          schoolId: ctx.schoolId,
          schoolYearId: line.schoolYearId,
          lineId: line.id,
          userId,
          title: input.title,
          duties: input.duties,
          startsOn: input.startsOn,
          endsOn: input.endsOn,
          basis: input.basis,
          hours: input.hours ?? null,
          hourlyRateCents: input.hourlyRateCents ?? null,
          amountCents: amount.amountCents,
          respondBy: input.respondBy,
          assignmentKind: input.assignmentKind ?? null,
          protocolEntryId: protocol.id,
          issuedBy: ctx.userId,
        });
        await fileForStaff(tx, ctx, userId, protocol.id);
        ids.push(id);
        signatures.push(protocol.signature);
      }
      await notify(tx, ctx.userId, ctx.schoolId, {
        kind: 'appointment',
        targetId: ids[0] ?? line.id,
        userIds,
      });
      return {
        result: { ids, protocolSignatures: signatures },
        record: {
          action: 'staff_appointment.issue',
          targetId: line.id,
          details: {
            appointments: ids,
            amountCents: amount.amountCents,
            protocol: signatures,
          },
        },
      };
    });
  }

  accept(ctx: SchoolContext, id: string): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const row = await this.answerable(tx, ctx, id);
      let staffAssignmentId: string | null = null;
      if (row.assignmentKind) {
        staffAssignmentId = newId('staffAssignment');
        await tx.insert(staffAssignments).values({
          id: staffAssignmentId,
          schoolId: ctx.schoolId,
          schoolYearId: row.schoolYearId,
          userId: row.userId,
          kind: row.assignmentKind,
          title: row.title,
          startsOn: row.startsOn,
          endsOn: row.endsOn,
          recordedBy: row.issuedBy,
        });
      }
      await tx
        .update(staffAppointments)
        .set({ status: 'accepted', answeredAt: new Date(), staffAssignmentId })
        .where(eq(staffAppointments.id, id));
      return {
        result: { id },
        record: {
          action: 'staff_appointment.accept',
          targetId: id,
          details: { staffAssignmentId },
        },
      };
    });
  }

  decline(ctx: SchoolContext, id: string, input: DeclineAppointment): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await this.answerable(tx, ctx, id);
      await tx
        .update(staffAppointments)
        .set({ status: 'declined', answeredAt: new Date(), declineReason: input.reason })
        .where(eq(staffAppointments.id, id));
      return {
        result: { id },
        record: { action: 'staff_appointment.decline', targetId: id, details: {} },
      };
    });
  }

  /** The principal revokes an appointment; an accepted one also leaves the organigram. */
  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    if (!hasCapability(ctx, 'appointments.issue'))
      throw forbidden('role_required', 'Le nomine le revoca il dirigente scolastico.');
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(staffAppointments).where(eq(staffAppointments.id, id));
      if (!row) throw notFound('appointment_not_found', 'Nomina inesistente.');
      if (row.cancelledAt)
        throw unprocessable('already_cancelled', 'La nomina è già stata revocata.');
      await tx
        .update(staffAppointments)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(staffAppointments.id, id));
      if (row.staffAssignmentId)
        await tx
          .update(staffAssignments)
          .set(cancellationBy(ctx, `Nomina revocata: ${input.reason}`))
          .where(
            and(
              eq(staffAssignments.id, row.staffAssignmentId),
              isNull(staffAssignments.cancelledAt),
            ),
          );
      return {
        result: { id },
        record: { action: 'staff_appointment.cancel', targetId: id, details: input },
      };
    });
  }

  /** Every appointment of a year, for the principal and the DSGA. */
  list(ctx: SchoolContext, schoolYearId: string): Promise<Appointment[]> {
    if (!hasCapability(ctx, 'appointments.issue') && !hasCapability(ctx, 'compensation.manage'))
      throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
    return this.actions.read(ctx, (tx) =>
      this.rows(tx, eq(staffAppointments.schoolYearId, schoolYearId)),
    );
  }

  /** The appointments of the person signed in, to read and answer. */
  mine(ctx: SchoolContext): Promise<Appointment[]> {
    return this.actions.read(ctx, (tx) => this.rows(tx, eq(staffAppointments.userId, ctx.userId)));
  }

  private async rows(tx: TenantTransaction, where: ReturnType<typeof eq>): Promise<Appointment[]> {
    const rows = await tx
      .select({
        a: staffAppointments,
        displayName: users.displayName,
        number: protocolEntries.number,
        year: protocolEntries.year,
        lineTitle: compensationLines.title,
        fundTitle: compensationFunds.title,
      })
      .from(staffAppointments)
      .innerJoin(users, eq(users.id, staffAppointments.userId))
      .innerJoin(protocolEntries, eq(protocolEntries.id, staffAppointments.protocolEntryId))
      .innerJoin(compensationLines, eq(compensationLines.id, staffAppointments.lineId))
      .innerJoin(compensationFunds, eq(compensationFunds.id, compensationLines.fundId))
      .where(where)
      .orderBy(desc(staffAppointments.createdAt), staffAppointments.id);
    const reports = await latestReports(
      tx,
      rows.map((r) => r.a.id),
    );
    return rows.map(({ a, displayName, number, year, lineTitle, fundTitle }) => ({
      id: a.id,
      userId: a.userId,
      displayName,
      title: a.title,
      duties: a.duties,
      startsOn: a.startsOn,
      endsOn: a.endsOn,
      basis: a.basis,
      hours: a.hours,
      hourlyRateCents: a.hourlyRateCents,
      amountCents: a.amountCents,
      respondBy: a.respondBy,
      status: a.status,
      answeredAt: a.answeredAt?.toISOString() ?? null,
      declineReason: a.declineReason,
      protocolSignature: protocolSignature(number, year),
      lineId: a.lineId,
      lineTitle,
      fundTitle,
      assignmentKind: a.assignmentKind,
      cancelled: a.cancelledAt !== null,
      cancellationReason: a.cancellationReason,
      report: viewOf(reports.get(a.id)),
    }));
  }

  private async answerable(tx: TenantTransaction, ctx: SchoolContext, id: string) {
    const [row] = await tx.select().from(staffAppointments).where(eq(staffAppointments.id, id));
    // Someone else's appointment is not even named.
    if (!row || row.userId !== ctx.userId)
      throw notFound('appointment_not_found', 'Nomina inesistente.');
    const problem = appointmentAnswerProblem(
      {
        userId: row.userId,
        status: row.status,
        cancelled: row.cancelledAt !== null,
        respondBy: row.respondBy,
      },
      ctx.userId,
      todayInItaly(),
    );
    if (problem) throw unprocessable(problem, ANSWER_PROBLEMS[problem]);
    return row;
  }
}

const viewOf = (r: Parameters<typeof reportView>[0] | undefined) => (r ? reportView(r) : null);

/** What a line already promises: appointments issued or accepted, not declined nor revoked. */
export async function promisedOn(tx: TenantTransaction, lineId: string): Promise<number> {
  const rows = await tx
    .select({ amountCents: staffAppointments.amountCents })
    .from(staffAppointments)
    .where(
      and(
        eq(staffAppointments.lineId, lineId),
        ne(staffAppointments.status, 'declined'),
        isNull(staffAppointments.cancelledAt),
      ),
    );
  return rows.reduce((s, r) => s + r.amountCents, 0);
}
