import { Inject, Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  ClassPayments,
  CreatedPaymentNotices,
  CreatedResponse,
  CreateInstalments,
  CreatePaymentNotices,
  PaymentCallbackBody,
  PaymentNotice,
  PaymentNoticeDocument,
  PaymentReceipt,
  Reconciliation,
  RefundRequest,
  SimulatePayment,
  TripPayments,
} from '@registro/contracts';
import {
  classGroups,
  enrollments,
  fieldTrips,
  paymentNotices,
  students,
  type TenantTransaction,
  tripParticipants,
} from '@registro/db';
import {
  checkDebtor,
  checkNoticeCancellation,
  checkRefund,
  creditorOf,
  type Id,
  instalmentDescription,
  isAdult,
  newId,
  orphanPositions,
  PAGOPA_QR,
  type PaymentStatus,
  pagoPaQrPayload,
  paymentStatus,
  paymentSummary,
  qrEncode,
  qrRows,
  type RefundCheck,
  studentPaymentState,
  verifyPaymentCallback,
} from '@registro/domain';
import { and, asc, desc, eq, gte, inArray, isNull, lte, or, type SQL } from 'drizzle-orm';
import { classOfStudent, hasCapability, relationToStudent, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unauthorized, unprocessable } from '../common/api-errors';
import { familyOf, notify } from '../common/notify';
import { APP_CONFIG, PAYMENT_GATEWAY } from '../common/tokens';
import type { AppConfig } from '../config';
import { FakePaymentGateway } from '../payment-gateway/fake';
import type { PaymentGateway, PositionState } from '../payment-gateway/payment-gateway';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { creditorSettingsOf, refundPolicyOf, schoolOf } from '../school-settings/criteria';

type Row = typeof paymentNotices.$inferSelect;

/**
 * pagoPA payment notices: issued by the office (one debt position per student at the payment
 * partner), seen by the family and the student of age, paid as the partner reports, cancelled
 * with a reason here and at the partner. Never edited.
 */
@Injectable()
export class PaymentsService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  create(ctx: SchoolContext, input: CreatePaymentNotices): Promise<CreatedPaymentNotices> {
    requirePayments(ctx);
    return this.compensated(ctx, (opened) =>
      this.actions.write(ctx, async (tx) => {
        const ids = await this.issue(tx, ctx, input, opened);
        const recipients = input.recipients;
        return {
          result: { ids },
          record: {
            action: 'payment_notice.create',
            targetId:
              recipients.kind === 'student'
                ? recipients.studentId
                : recipients.kind === 'class'
                  ? recipients.classGroupId
                  : (input.fieldTripId ?? null),
            // Amounts and purpose only: no codice fiscale, no names in the audit trail.
            details: {
              recipients: recipients.kind,
              count: ids.length,
              purpose: input.purpose,
              amountCents: input.amountCents,
              dueOn: input.dueOn,
              fieldTripId: input.fieldTripId ?? null,
              gateway: this.gateway.name,
            },
          },
        };
      }),
    );
  }

  /**
   * The positions are opened at the partner while the notices are written; if the transaction
   * fails after some were opened (a refused row, a lost connection), those positions are cancelled
   * at the partner, so no family sees a debt (in the IO app too) the registro does not know.
   */
  private async compensated<T>(
    ctx: SchoolContext,
    run: (opened: string[]) => Promise<T>,
  ): Promise<T> {
    const opened: string[] = [];
    try {
      return await run(opened);
    } catch (error) {
      for (const iuv of opened)
        await this.gateway.cancel(ctx.schoolId, iuv).catch(() => {
          // Left open at the partner: the periodic reconciliation (PAG-5) finds it orphaned.
        });
      throw error;
    }
  }

  /** Opens a position per debtor and records the notices, inside the caller's transaction. */
  private async issue(
    tx: TenantTransaction,
    ctx: SchoolContext,
    input: CreatePaymentNotices,
    opened: string[],
  ): Promise<string[]> {
    const today = todayInItaly();
    if (input.dueOn < today)
      throw unprocessable('due_date_past', 'La scadenza dell’avviso è già passata.');
    if (input.fieldTripId) {
      const [trip] = await tx.select().from(fieldTrips).where(eq(fieldTrips.id, input.fieldTripId));
      if (!trip) throw notFound('field_trip_not_found', 'Uscita inesistente.');
      if (trip.cancelledAt) throw unprocessable('trip_cancelled', 'L’uscita è annullata.');
    }
    const debtors = await this.debtors(tx, input, today);
    if (debtors.length === 0)
      throw unprocessable('no_debtors', 'Nessuno studente a cui intestare l’avviso.');
    // pagoPA identifies the debtor by codice fiscale: every student needs one, or none is issued.
    for (const reason of ['debtor_tax_code_missing', 'debtor_tax_code_invalid'] as const) {
      const wrong = debtors.filter((d) => {
        const check = checkDebtor(d.taxCode);
        return !check.ok && check.reason === reason;
      });
      if (wrong.length > 0)
        throw unprocessable(
          reason,
          `${reason === 'debtor_tax_code_missing' ? 'Manca' : 'Non è valido'} il codice fiscale di: ${wrong
            .map((d) => `${d.givenName} ${d.familyName}`)
            .join(', ')}. Serve a pagoPA per intestare l’avviso.`,
        );
    }
    const ids: string[] = [];
    for (const debtor of debtors) {
      const id = newId('paymentNotice');
      const position = await this.gateway.open({
        reference: id,
        schoolId: ctx.schoolId,
        debtor: {
          taxCode: (checkDebtor(debtor.taxCode) as { taxCode: string }).taxCode,
          fullName: `${debtor.givenName} ${debtor.familyName}`,
        },
        description: input.description,
        amountCents: input.amountCents,
        dueOn: input.dueOn,
      });
      opened.push(position.iuv);
      await tx.insert(paymentNotices).values({
        id,
        schoolId: ctx.schoolId,
        studentId: debtor.id,
        classGroupId: debtor.classGroupId,
        fieldTripId: input.fieldTripId ?? null,
        purpose: input.purpose,
        description: input.description,
        amountCents: input.amountCents,
        dueOn: input.dueOn,
        gateway: this.gateway.name,
        iuv: position.iuv,
        noticeCode: position.noticeCode,
        createdBy: ctx.userId,
      });
      await notify(tx, ctx.userId, ctx.schoolId, {
        kind: 'payment',
        targetId: id,
        studentId: debtor.id,
        userIds: await familyOf(tx, [debtor.id], today),
      });
      ids.push(id);
    }
    return ids;
  }

  /**
   * A payment in instalments (acconto e saldo): one notice per instalment and student, in one act;
   * the causale says which instalment it is.
   */
  createInstalments(ctx: SchoolContext, input: CreateInstalments): Promise<CreatedPaymentNotices> {
    requirePayments(ctx);
    return this.compensated(ctx, (opened) =>
      this.actions.write(ctx, async (tx) => {
        const ids: string[] = [];
        for (const instalment of input.instalments)
          ids.push(
            ...(await this.issue(
              tx,
              ctx,
              {
                recipients: input.recipients,
                purpose: input.purpose,
                fieldTripId: input.fieldTripId,
                description: instalmentDescription(input.description, instalment.label),
                amountCents: instalment.amountCents,
                dueOn: instalment.dueOn,
              },
              opened,
            )),
          );
        return {
          result: { ids },
          record: {
            action: 'payment_notice.create_instalments',
            targetId: input.fieldTripId ?? null,
            details: {
              recipients: input.recipients.kind,
              count: ids.length,
              instalments: input.instalments.length,
              purpose: input.purpose,
            },
          },
        };
      }),
    );
  }

  /** How the payments of a field trip stand, student by student and overall. */
  forTrip(ctx: SchoolContext, tripId: string): Promise<TripPayments> {
    requirePayments(ctx);
    return this.actions.read(ctx, async (tx) => {
      const [trip] = await tx.select().from(fieldTrips).where(eq(fieldTrips.id, tripId));
      if (!trip) throw notFound('field_trip_not_found', 'Uscita inesistente.');
      const notices = await this.notices(
        tx,
        eq(paymentNotices.fieldTripId, tripId),
        todayInItaly(),
      );
      const byStudent = new Map<string, PaymentNotice[]>();
      for (const n of notices)
        byStudent.set(n.studentId, [...(byStudent.get(n.studentId) ?? []), n]);
      return {
        fieldTripId: tripId,
        students: [...byStudent.entries()].map(([studentId, own]) => ({
          studentId,
          studentName: own[0]?.studentName ?? '',
          state: studentPaymentState(own),
          notices: [...own].sort((a, b) => a.dueOn.localeCompare(b.dueOn)),
        })),
        summary: paymentSummary(notices),
      };
    });
  }

  /** The notices of a student: their family, the student of age, the payments office. */
  forStudent(ctx: SchoolContext, studentId: string): Promise<PaymentNotice[]> {
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      await this.requireVisible(tx, ctx, studentId, today);
      return this.notices(tx, eq(paymentNotices.studentId, studentId), today);
    });
  }

  /** Who sees a student's notices: their family, the student of age, the payments office. */
  private async requireVisible(
    tx: TenantTransaction,
    ctx: SchoolContext,
    studentId: string,
    today: string,
  ) {
    const relation = await relationToStudent(tx, ctx, studentId, today);
    if (relation === 'teacher' || (relation === 'admin' && !hasCapability(ctx, 'payments.manage')))
      throw forbidden(
        'payments_not_visible',
        'Gli avvisi di pagamento li vedono la famiglia e chi segue i pagamenti.',
      );
    if (relation === 'self') {
      const [student] = await tx
        .select({ birthDate: students.birthDate })
        .from(students)
        .where(eq(students.id, studentId));
      if (!student || !isAdult(student.birthDate, today))
        throw forbidden(
          'payments_not_visible',
          'Gli avvisi di pagamento di uno studente minorenne li vede la famiglia.',
        );
    }
  }

  /**
   * The printable notice (PAG-3): the school as creditor, the student as debtor, the codice
   * avviso and the QR code of the pagoPA specifications. For whoever sees the notices of the
   * student; an open notice only (a paid one has its receipt, a cancelled one is not paid).
   */
  document(ctx: SchoolContext, id: string): Promise<PaymentNoticeDocument> {
    return this.actions.read(ctx, async (tx) => {
      const row = await this.notice(tx, id);
      await this.requireVisible(tx, ctx, row.studentId, todayInItaly());
      if (row.cancelledAt)
        throw unprocessable('notice_cancelled', 'L’avviso è annullato: non va pagato.');
      if (row.paidAt)
        throw unprocessable('notice_paid', 'L’avviso è già pagato: scarica la ricevuta.');
      const school = await schoolOf(tx);
      const creditor = creditorOf(await creditorSettingsOf(tx), school?.name ?? '');
      if (!creditor.ok)
        throw unprocessable(
          'creditor_missing',
          'Manca il codice fiscale della scuola: il DSGA o il dirigente lo inserisce in «Pagamenti», blocco «La scuola sull’avviso pagoPA».',
        );
      const debtor = await this.debtorOf(tx, row.studentId);
      const qrPayload = pagoPaQrPayload({
        noticeCode: row.noticeCode,
        creditorTaxCode: creditor.creditor.taxCode,
        amountCents: row.amountCents,
      });
      const qr = qrEncode(qrPayload, PAGOPA_QR);
      if (!qr.ok) throw new Error(`QR code of notice ${row.id} not encoded: ${qr.reason}`);
      return {
        id: row.id,
        creditor: creditor.creditor,
        debtor,
        description: row.description,
        amountCents: row.amountCents,
        dueOn: row.dueOn,
        noticeCode: row.noticeCode,
        iuv: row.iuv,
        qrPayload,
        qrRows: qrRows(qr.code),
        issuedAt: row.createdAt.toISOString(),
      };
    });
  }

  /** The receipt of a paid notice, as recorded from the payment partner. */
  receipt(ctx: SchoolContext, id: string): Promise<PaymentReceipt> {
    return this.actions.read(ctx, async (tx) => {
      const row = await this.notice(tx, id);
      await this.requireVisible(tx, ctx, row.studentId, todayInItaly());
      if (!row.paidAt)
        throw unprocessable('notice_not_paid', 'L’avviso non risulta pagato: la ricevuta non c’è.');
      const school = await schoolOf(tx);
      const settings = await creditorSettingsOf(tx);
      return {
        id: row.id,
        creditor: {
          name: settings.creditorName ?? school?.name ?? '',
          taxCode: settings.creditorTaxCode,
          cbillCode: settings.cbillCode,
          info: settings.creditorInfo,
        },
        debtor: await this.debtorOf(tx, row.studentId),
        description: row.description,
        amountCents: row.amountCents,
        noticeCode: row.noticeCode,
        iuv: row.iuv,
        paidAt: row.paidAt.toISOString(),
        paymentReference: row.paymentReference,
        recordedAt: row.paymentRecordedAt?.toISOString() ?? null,
      };
    });
  }

  private async debtorOf(tx: TenantTransaction, studentId: string) {
    const [student] = await tx
      .select({
        givenName: students.givenName,
        familyName: students.familyName,
        taxCode: students.taxCode,
      })
      .from(students)
      .where(eq(students.id, studentId));
    if (!student) throw notFound('student_not_found', 'Studente inesistente.');
    const check = checkDebtor(student.taxCode);
    return {
      name: `${student.givenName} ${student.familyName}`,
      taxCode: check.ok ? check.taxCode : (student.taxCode ?? ''),
    };
  }

  /** The state of a class: every notice issued to its students, by status and amount. */
  forClass(ctx: SchoolContext, classGroupId: string): Promise<ClassPayments> {
    requirePayments(ctx);
    return this.actions.read(ctx, async (tx) => {
      const [cls] = await tx
        .select({ id: classGroups.id })
        .from(classGroups)
        .where(eq(classGroups.id, classGroupId));
      if (!cls) throw notFound('class_not_found', 'Classe inesistente.');
      const notices = await this.notices(
        tx,
        eq(paymentNotices.classGroupId, classGroupId),
        todayInItaly(),
      );
      return { classGroupId, notices, summary: paymentSummary(notices) };
    });
  }

  /** Cancelled with a reason, at the partner first: a paid notice is not cancelled. */
  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requirePayments(ctx);
    return this.actions.write(ctx, async (tx) => {
      const row = await this.notice(tx, id);
      this.requireCancellable(row);
      const state = await this.gateway.state(ctx.schoolId, row.iuv);
      if (state.state === 'paid')
        throw unprocessable(
          'notice_paid',
          'Il pagamento risulta già eseguito presso pagoPA: aggiorna lo stato dell’avviso.',
        );
      if (state.state === 'open') await this.gateway.cancel(ctx.schoolId, row.iuv);
      await tx
        .update(paymentNotices)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(paymentNotices.id, id));
      return {
        result: { id },
        record: { action: 'payment_notice.cancel', targetId: id, details: input },
      };
    });
  }

  /**
   * The refund of a paid notice (PAG-6): the money goes back to the payer by bank transfer,
   * outside pagoPA, so the position at the partner stays paid and nothing is asked of it. Recorded
   * once, with reason, author and day, for the whole amount or (if the school allows) part of it;
   * the notice stays paid in its history, with the refund beside it. The family is told.
   */
  refund(ctx: SchoolContext, id: string, input: RefundRequest): Promise<CreatedResponse> {
    requirePayments(ctx);
    return this.actions.write(ctx, async (tx) => {
      const row = await this.notice(tx, id);
      const today = todayInItaly();
      const check = checkRefund(
        {
          status: statusOf(row, today),
          amountCents: row.amountCents,
          paidOn: row.paidAt ? todayInItaly(row.paidAt) : null,
        },
        input,
        today,
        await refundPolicyOf(tx),
      );
      if (!check.ok) throw unprocessable(check.reason, REFUND_REFUSALS[check.reason]);
      await tx
        .update(paymentNotices)
        .set({
          refundedAt: new Date(),
          refundedOn: input.refundedOn,
          refundedBy: ctx.userId,
          refundReason: input.reason,
          refundAmountCents: check.amountCents,
          refundReference: input.reference ?? null,
        })
        .where(eq(paymentNotices.id, id));
      await notify(tx, ctx.userId, ctx.schoolId, {
        kind: 'payment',
        targetId: id,
        studentId: row.studentId,
        userIds: await familyOf(tx, [row.studentId], today),
      });
      return {
        result: { id },
        record: {
          action: 'payment_notice.refund',
          targetId: id,
          // The reason is the school's; the transfer reference stays on the notice only.
          details: {
            reason: input.reason,
            refundedOn: input.refundedOn,
            amountCents: check.amountCents,
            partial: check.amountCents < row.amountCents,
            withReference: input.reference !== undefined,
          },
        },
      };
    });
  }

  /** Reads the position at the partner and records the payment it reports. */
  refresh(ctx: SchoolContext, id: string): Promise<PaymentNotice> {
    requirePayments(ctx);
    return this.actions.write(ctx, async (tx) => {
      const row = await this.notice(tx, id);
      const state =
        row.paidAt || row.cancelledAt ? null : await this.gateway.state(ctx.schoolId, row.iuv);
      if (state) await this.recordPayment(tx, row, state);
      // Cancelled at the partner but not here (the cancellation here failed after the partner's):
      // the registro follows the partner, with a reason that says so.
      if (state?.state === 'cancelled')
        await tx
          .update(paymentNotices)
          .set(cancellationBy(ctx, 'Annullato presso il partner di pagamento'))
          .where(eq(paymentNotices.id, row.id));
      return {
        result: await this.view(tx, id),
        record: {
          action: 'payment_notice.refresh',
          targetId: id,
          details: { state: state?.state ?? null },
        },
      };
    });
  }

  /**
   * Reconciliation (to run periodically): every open notice is read at the partner and a payment
   * it reports is recorded; positions open at the partner that the registro does not know (a
   * transaction that failed after opening them) are cancelled there.
   */
  reconcile(ctx: SchoolContext): Promise<Reconciliation> {
    requirePayments(ctx);
    return this.actions.write(ctx, async (tx) => {
      const all = await tx
        .select()
        .from(paymentNotices)
        .where(eq(paymentNotices.gateway, this.gateway.name));
      const open = all.filter((r) => !r.paidAt && !r.cancelledAt);
      let paid = 0;
      for (const row of open) {
        const state = await this.gateway.state(ctx.schoolId, row.iuv);
        if (state.state === 'paid') {
          await this.recordPayment(tx, row, state);
          paid++;
        }
      }
      const orphans = orphanPositions(
        await this.gateway.openPositions(ctx.schoolId),
        new Set(all.map((r) => r.id)),
      );
      for (const o of orphans) await this.gateway.cancel(ctx.schoolId, o.iuv);
      return {
        result: { checked: open.length, paid, orphansCancelled: orphans.length },
        record: {
          action: 'payment_notice.reconcile',
          targetId: null,
          details: { checked: open.length, paid, orphansCancelled: orphans.length },
        },
      };
    });
  }

  /**
   * The partner reports a payment, signed with the shared secret: the notice is recorded paid.
   * Without a valid signature nothing is read or written (401). Repeated callbacks are harmless.
   */
  callback(input: PaymentCallbackBody, signature: string | undefined): Promise<{ ok: true }> {
    const secret = this.config.PAYMENTS_CALLBACK_SECRET;
    if (!secret || !signature || !verifyPaymentCallback(secret, input, signature))
      throw unauthorized('invalid_signature', 'Firma della notifica di pagamento non valida.');
    // Validated as a school id by the contract; RLS keeps the work inside that school.
    return this.actions.system(input.schoolId as Id<'school'>, async (tx) => {
      const [row] = await tx
        .select()
        .from(paymentNotices)
        .where(
          and(eq(paymentNotices.gateway, this.gateway.name), eq(paymentNotices.iuv, input.iuv)),
        );
      if (!row) throw notFound('payment_notice_not_found', 'Avviso inesistente.');
      if (!row.paidAt)
        await this.recordPayment(tx, row, {
          state: 'paid',
          paidAt: new Date(input.paidAt),
          paymentReference: input.paymentReference,
        });
      return {
        result: { ok: true as const },
        record: {
          action: 'payment_notice.callback',
          targetId: row.id,
          details: { alreadyPaid: row.paidAt !== null, cancelled: row.cancelledAt !== null },
        },
      };
    });
  }

  /**
   * Development and tests only: pays the position at the fake partner and records it. With a
   * real partner the endpoint does not exist (404).
   */
  simulatePayment(ctx: SchoolContext, id: string, input: SimulatePayment): Promise<PaymentNotice> {
    const gateway = this.gateway;
    if (!(gateway instanceof FakePaymentGateway))
      throw notFound('not_available', 'Disponibile solo con il driver di pagamento finto.');
    requirePayments(ctx);
    const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();
    if (paidAt.getTime() > Date.now())
      throw unprocessable('paid_in_future', 'Un pagamento non si registra nel futuro.');
    return this.actions.write(ctx, async (tx) => {
      const row = await this.notice(tx, id);
      if (row.cancelledAt) throw unprocessable('notice_cancelled', 'L’avviso è annullato.');
      if (row.paidAt) throw unprocessable('notice_paid', 'L’avviso è già pagato.');
      if (paidAt < row.createdAt)
        throw unprocessable('paid_before_notice', 'Il pagamento non precede l’avviso.');
      const state = await gateway.simulatePayment(ctx.schoolId, row.iuv, paidAt);
      await this.recordPayment(tx, row, state);
      return {
        result: await this.view(tx, id),
        record: { action: 'payment_notice.simulate_payment', targetId: id, details: {} },
      };
    });
  }

  private async recordPayment(tx: TenantTransaction, row: Row, state: PositionState) {
    if (state.state !== 'paid') return;
    await tx
      .update(paymentNotices)
      .set({
        paidAt: state.paidAt,
        paymentReference: state.paymentReference,
        paymentRecordedAt: new Date(),
      })
      .where(eq(paymentNotices.id, row.id));
  }

  private requireCancellable(row: Row) {
    const check = checkNoticeCancellation(statusOf(row, todayInItaly()));
    if (!check.ok)
      throw unprocessable(
        check.reason,
        check.reason === 'notice_paid' ? 'L’avviso è già pagato.' : 'L’avviso è già annullato.',
      );
  }

  /** The students a request is for, with their codice fiscale and the class they are in. */
  private async debtors(tx: TenantTransaction, input: CreatePaymentNotices, today: string) {
    const recipients = input.recipients;
    let rows: { id: string; classGroupId: string | null }[];
    if (recipients.kind === 'student') {
      rows = [
        {
          id: recipients.studentId,
          classGroupId: await classOfStudent(tx, recipients.studentId, today),
        },
      ];
    } else if (recipients.kind === 'class') {
      const [cls] = await tx
        .select({ id: classGroups.id })
        .from(classGroups)
        .where(eq(classGroups.id, recipients.classGroupId));
      if (!cls) throw notFound('class_not_found', 'Classe inesistente.');
      rows = await tx
        .select({ id: enrollments.studentId, classGroupId: enrollments.classGroupId })
        .from(enrollments)
        .where(
          and(
            eq(enrollments.classGroupId, recipients.classGroupId),
            lte(enrollments.startsOn, today),
            or(isNull(enrollments.endsOn), gte(enrollments.endsOn, today)),
          ),
        );
    } else {
      if (!input.fieldTripId)
        throw badRequest('field_trip_required', 'Indica l’uscita di cui avvisare i partecipanti.');
      const participants = await tx
        .select({ id: tripParticipants.studentId })
        .from(tripParticipants)
        .where(
          and(eq(tripParticipants.tripId, input.fieldTripId), isNull(tripParticipants.cancelledAt)),
        );
      rows = [];
      for (const p of participants)
        rows.push({ id: p.id, classGroupId: await classOfStudent(tx, p.id, today) });
    }
    if (rows.length === 0) return [];
    const people = await tx
      .select({
        id: students.id,
        givenName: students.givenName,
        familyName: students.familyName,
        taxCode: students.taxCode,
      })
      .from(students)
      .where(
        inArray(
          students.id,
          rows.map((r) => r.id),
        ),
      )
      .orderBy(asc(students.familyName), asc(students.givenName));
    if (recipients.kind === 'student' && people.length === 0)
      throw notFound('student_not_found', 'Studente inesistente.');
    const classOf = new Map(rows.map((r) => [r.id, r.classGroupId]));
    return people.map((p) => ({ ...p, classGroupId: classOf.get(p.id) ?? null }));
  }

  private async notice(tx: TenantTransaction, id: string): Promise<Row> {
    const [row] = await tx.select().from(paymentNotices).where(eq(paymentNotices.id, id));
    if (!row) throw notFound('payment_notice_not_found', 'Avviso di pagamento inesistente.');
    return row;
  }

  private async view(tx: TenantTransaction, id: string): Promise<PaymentNotice> {
    const [notice] = await this.notices(tx, eq(paymentNotices.id, id), todayInItaly());
    if (!notice) throw notFound('payment_notice_not_found', 'Avviso di pagamento inesistente.');
    return notice;
  }

  private async notices(
    tx: TenantTransaction,
    where: SQL,
    today: string,
  ): Promise<PaymentNotice[]> {
    const rows = await tx
      .select({ n: paymentNotices, givenName: students.givenName, familyName: students.familyName })
      .from(paymentNotices)
      .innerJoin(students, eq(students.id, paymentNotices.studentId))
      .where(where)
      .orderBy(desc(paymentNotices.dueOn), asc(students.familyName), asc(students.givenName));
    return rows.map(({ n, givenName, familyName }) => ({
      id: n.id,
      studentId: n.studentId,
      studentName: `${givenName} ${familyName}`,
      classGroupId: n.classGroupId,
      fieldTripId: n.fieldTripId,
      purpose: n.purpose,
      description: n.description,
      amountCents: n.amountCents,
      dueOn: n.dueOn,
      noticeCode: n.noticeCode,
      iuv: n.iuv,
      status: statusOf(n, today),
      paidAt: n.paidAt?.toISOString() ?? null,
      paymentReference: n.paymentReference,
      createdAt: n.createdAt.toISOString(),
      cancellation: cancellationOf(n),
      refund:
        n.refundedAt && n.refundedOn && n.refundedBy && n.refundAmountCents !== null
          ? {
              refundedOn: n.refundedOn,
              amountCents: n.refundAmountCents,
              reason: n.refundReason ?? '',
              reference: n.refundReference,
              refundedBy: n.refundedBy,
              refundedAt: n.refundedAt.toISOString(),
            }
          : null,
    }));
  }
}

function statusOf(row: Row, today: string): PaymentStatus {
  return paymentStatus(
    {
      paid: row.paidAt !== null,
      cancelled: row.cancelledAt !== null,
      refunded: row.refundedAt !== null,
      dueOn: row.dueOn,
    },
    today,
  );
}

const REFUND_REFUSALS: Record<Extract<RefundCheck, { ok: false }>['reason'], string> = {
  notice_not_paid: 'Si rimborsa solo un avviso pagato.',
  notice_cancelled: 'L’avviso è annullato: non c’è niente da rimborsare.',
  notice_refunded: 'Il rimborso di questo avviso è già registrato.',
  refund_in_future: 'Il rimborso si registra quando il bonifico è fatto, non prima.',
  refund_before_payment: 'Il rimborso non precede il pagamento.',
  refund_amount_too_high: 'Non si rimborsa più di quanto è stato pagato.',
  partial_refund_not_allowed:
    'Il regolamento della scuola prevede solo il rimborso dell’intero importo.',
  transfer_reference_required:
    'Il regolamento della scuola chiede il riferimento del bonifico (CRO o TRN).',
};

function requirePayments(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'payments.manage'))
    throw forbidden('role_required', 'Il tuo ruolo non permette questa operazione.');
}
