import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  CreateTextbookAid,
  CreateTextbookCopy,
  CreateTextbookLoan,
  CreateTextbookLoanRequest,
  DecideTextbookLoanRequest,
  ReturnTextbookLoan,
  StudentTextbookLoans,
  TextbookAid,
  TextbookCopy,
  TextbookLoan,
  TextbookLoanRequest,
} from '@registro/contracts';
import {
  classGroups,
  enrollments,
  schoolYears,
  students,
  type TenantTransaction,
  textbookAids,
  textbookCopies,
  textbookLoanRequests,
  textbookLoans,
} from '@registro/db';
import {
  checkLoanDelivery,
  checkLoanReturn,
  isAdult,
  isLoanOverdue,
  loanDueOn,
  newId,
  normalizeIsbn,
  rankLoanRequests,
} from '@registro/domain';
import { and, asc, desc, eq, inArray, isNull, type SQL } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  isAdmin,
  relationToStudent,
  requireAnyRole,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { textbookLoanPolicyOf } from '../school-settings/criteria';

const NOT_LENDABLE: Record<string, string> = {
  copy_not_lendable: 'Questa copia non si presta: è fuori inventario, danneggiata o persa.',
  copy_on_loan: 'Questa copia è già in prestito: registra prima la restituzione.',
  due_before_delivery: 'La data di restituzione viene prima della consegna.',
};

/**
 * Books lent by the school (comodato d'uso, TXT-3): the copies of the stock, the requests of the
 * families ranked by the school's criteria, the deliveries and returns with the state of the
 * copy, the contributions and vouchers received per student. The office (who runs the register)
 * manages them; the family and the student see their own.
 */
@Injectable()
export class TextbookLoansService {
  constructor(private readonly actions: SchoolActions) {}

  createCopy(ctx: SchoolContext, input: CreateTextbookCopy): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('textbookCopy');
    return this.actions.write(ctx, async (tx) => {
      const isbn = normalizeIsbn(input.isbn);
      if (!isbn) throw badRequest('invalid_isbn', 'ISBN non valido: controlla le cifre.');
      await tx.insert(textbookCopies).values({
        id,
        schoolId: ctx.schoolId,
        isbn,
        title: input.title,
        inventoryNumber: input.inventoryNumber,
        condition: input.condition,
        notes: input.notes ?? null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'textbook_copy.create',
          targetId: id,
          details: { isbn, inventoryNumber: input.inventoryNumber, condition: input.condition },
        },
      };
    });
  }

  /** Out of the stock (worn out, lost and paid back): with the reason, never while on loan. */
  retireCopy(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const copy = await this.copy(tx, id);
      if (copy.cancelledAt) throw unprocessable('copy_retired', 'La copia è già fuori inventario.');
      if (await this.openLoanOf(tx, id))
        throw unprocessable('copy_on_loan', NOT_LENDABLE.copy_on_loan ?? '');
      await tx
        .update(textbookCopies)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(textbookCopies.id, id));
      return {
        result: { id },
        record: { action: 'textbook_copy.retire', targetId: id, details: input },
      };
    });
  }

  copies(ctx: SchoolContext): Promise<TextbookCopy[]> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(textbookCopies)
        .orderBy(asc(textbookCopies.title), asc(textbookCopies.inventoryNumber));
      const open = await tx
        .select({ id: textbookLoans.id, copyId: textbookLoans.copyId })
        .from(textbookLoans)
        .where(and(isNull(textbookLoans.returnedOn), isNull(textbookLoans.cancelledAt)));
      const loanOf = new Map(open.map((l) => [l.copyId, l.id]));
      return rows.map((c) => ({
        id: c.id,
        isbn: c.isbn,
        title: c.title,
        inventoryNumber: c.inventoryNumber,
        condition: c.condition,
        notes: c.notes,
        loanId: loanOf.get(c.id) ?? null,
        cancellation: cancellationOf(c),
      }));
    });
  }

  /**
   * By a guardian, the student of age or the office: the request declares the household ISEE,
   * which a minor student does not declare (as for the payments).
   */
  createRequest(ctx: SchoolContext, input: CreateTextbookLoanRequest): Promise<CreatedResponse> {
    const id = newId('textbookLoanRequest');
    return this.actions.write(ctx, async (tx) => {
      const today = todayInItaly();
      const relation = await relationToStudent(tx, ctx, input.studentId, today);
      if (relation === 'teacher')
        throw forbidden(
          'role_required',
          'La domanda la presenta la famiglia, lo studente maggiorenne o la segreteria.',
        );
      if (relation === 'self' && !(await this.isAdultStudent(tx, input.studentId, today)))
        throw forbidden(
          'request_not_allowed',
          'La domanda la presenta la famiglia o lo studente maggiorenne.',
        );
      const schoolYearId = input.schoolYearId ?? (await this.latestYear(tx));
      await tx.insert(textbookLoanRequests).values({
        id,
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        schoolYearId,
        iseeCents: input.iseeCents ?? null,
        dependentChildren: input.dependentChildren ?? null,
        notes: input.notes ?? null,
        submittedBy: ctx.userId,
      });
      // The ISEE stays in the request: the trace does not copy economic data.
      return {
        result: { id },
        record: {
          action: 'textbook_loan_request.create',
          targetId: id,
          details: { studentId: input.studentId, schoolYearId },
        },
      };
    });
  }

  decideRequest(
    ctx: SchoolContext,
    id: string,
    input: DecideTextbookLoanRequest,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const row = await this.request(tx, id);
      if (row.cancelledAt) throw unprocessable('request_withdrawn', 'La domanda è stata ritirata.');
      if (row.status !== 'submitted')
        throw unprocessable('already_decided', 'La domanda è già stata decisa.');
      if (input.status === 'refused' && !input.note)
        throw badRequest('note_required', 'Scrivi alla famiglia perché la domanda non è accolta.');
      await tx
        .update(textbookLoanRequests)
        .set({
          status: input.status,
          decisionNote: input.note ?? null,
          decidedBy: ctx.userId,
          decidedAt: new Date(),
        })
        .where(eq(textbookLoanRequests.id, id));
      return {
        result: { id },
        record: {
          action: 'textbook_loan_request.decide',
          targetId: id,
          details: { status: input.status },
        },
      };
    });
  }

  /** Withdrawn by who submitted it, or by the office, before the decision. */
  withdrawRequest(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const row = await this.request(tx, id);
      if (!isAdmin(ctx) && row.submittedBy !== ctx.userId)
        throw forbidden(
          'not_your_request',
          'Ritira la domanda chi l’ha presentata o la segreteria.',
        );
      if (row.cancelledAt) throw unprocessable('request_withdrawn', 'La domanda è già ritirata.');
      if (row.status !== 'submitted')
        throw unprocessable('already_decided', 'La domanda è già stata decisa.');
      await tx
        .update(textbookLoanRequests)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(textbookLoanRequests.id, id));
      return {
        result: { id },
        record: { action: 'textbook_loan_request.withdraw', targetId: id, details: input },
      };
    });
  }

  /** The requests of a year in the order of the school's criteria, for the office. */
  requests(ctx: SchoolContext, schoolYearId: string): Promise<TextbookLoanRequest[]> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, (tx) =>
      this.rankedRequests(tx, eq(textbookLoanRequests.schoolYearId, schoolYearId), schoolYearId),
    );
  }

  deliver(ctx: SchoolContext, input: CreateTextbookLoan): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('textbookLoan');
    return this.actions.write(ctx, async (tx) => {
      const copy = await this.copy(tx, input.copyId);
      const policy = await textbookLoanPolicyOf(tx);
      const dueOn = input.dueOn ?? loanDueOn(input.deliveredOn, policy.returnBy);
      const check = checkLoanDelivery({
        condition: copy.condition,
        retired: copy.cancelledAt !== null,
        onLoan: (await this.openLoanOf(tx, copy.id)) !== null,
        deliveredOn: input.deliveredOn,
        dueOn,
      });
      if (!check.ok) throw unprocessable(check.reason, NOT_LENDABLE[check.reason] ?? '');
      if (input.requestId) {
        const request = await this.request(tx, input.requestId);
        if (request.studentId !== input.studentId || request.cancelledAt)
          throw unprocessable('request_mismatch', 'La domanda non è di questo studente.');
        if (request.schoolYearId !== input.schoolYearId)
          throw unprocessable('request_mismatch', 'La domanda è di un altro anno scolastico.');
        if (request.status !== 'granted')
          throw unprocessable(
            'request_not_granted',
            'La domanda non è stata accolta: accoglila prima di consegnare il libro.',
          );
      }
      await tx.insert(textbookLoans).values({
        id,
        schoolId: ctx.schoolId,
        copyId: copy.id,
        studentId: input.studentId,
        schoolYearId: input.schoolYearId,
        requestId: input.requestId ?? null,
        deliveredOn: input.deliveredOn,
        conditionOut: copy.condition,
        dueOn,
        deliveredBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'textbook_loan.deliver',
          targetId: id,
          details: { copyId: copy.id, studentId: input.studentId, dueOn },
        },
      };
    });
  }

  /** The copy comes back once; its state becomes the state it came back in. */
  giveBack(ctx: SchoolContext, id: string, input: ReturnTextbookLoan): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const loan = await this.loan(tx, id);
      if (loan.cancelledAt) throw unprocessable('loan_cancelled', 'Il prestito è stato annullato.');
      const check = checkLoanReturn({
        deliveredOn: loan.deliveredOn,
        returnedOn: loan.returnedOn,
        on: input.returnedOn,
      });
      if (!check.ok)
        throw unprocessable(
          check.reason,
          check.reason === 'already_returned'
            ? 'La copia è già stata restituita.'
            : 'La restituzione viene prima della consegna.',
        );
      await tx
        .update(textbookLoans)
        .set({
          returnedOn: input.returnedOn,
          conditionIn: input.condition,
          returnNotes: input.notes ?? null,
          returnedRecordedBy: ctx.userId,
        })
        .where(eq(textbookLoans.id, id));
      await tx
        .update(textbookCopies)
        .set({ condition: input.condition })
        .where(eq(textbookCopies.id, loan.copyId));
      return {
        result: { id },
        record: {
          action: 'textbook_loan.return',
          targetId: id,
          details: { returnedOn: input.returnedOn, condition: input.condition },
        },
      };
    });
  }

  /** A delivery recorded by mistake, before the return. */
  cancelLoan(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const loan = await this.loan(tx, id);
      if (loan.cancelledAt) throw unprocessable('loan_cancelled', 'Il prestito è già annullato.');
      if (loan.returnedOn)
        throw unprocessable('already_returned', 'La copia è già stata restituita.');
      await tx
        .update(textbookLoans)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(textbookLoans.id, id));
      return {
        result: { id },
        record: { action: 'textbook_loan.cancel', targetId: id, details: input },
      };
    });
  }

  loans(ctx: SchoolContext, schoolYearId: string): Promise<TextbookLoan[]> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, (tx) =>
      this.loanRows(tx, eq(textbookLoans.schoolYearId, schoolYearId)),
    );
  }

  createAid(ctx: SchoolContext, input: CreateTextbookAid): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('textbookAid');
    return this.actions.write(ctx, async (tx) => {
      await tx.insert(textbookAids).values({
        id,
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        schoolYearId: input.schoolYearId,
        kind: input.kind,
        amountCents: input.amountCents,
        source: input.source,
        receivedOn: input.receivedOn,
        reference: input.reference ?? null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'textbook_aid.create',
          targetId: id,
          details: { studentId: input.studentId, kind: input.kind },
        },
      };
    });
  }

  cancelAid(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(textbookAids).where(eq(textbookAids.id, id));
      if (!row) throw notFound('aid_not_found', 'Contributo inesistente.');
      if (row.cancelledAt) throw unprocessable('aid_cancelled', 'Il contributo è già annullato.');
      await tx
        .update(textbookAids)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(textbookAids.id, id));
      return {
        result: { id },
        record: { action: 'textbook_aid.cancel', targetId: id, details: input },
      };
    });
  }

  aids(ctx: SchoolContext, schoolYearId: string): Promise<TextbookAid[]> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, (tx) =>
      this.aidRows(tx, eq(textbookAids.schoolYearId, schoolYearId)),
    );
  }

  /**
   * What a student has on loan and when it goes back, the requests and the aids: for the student,
   * the guardians (as the school and the student of age allow) and the office. Not the teachers:
   * the ISEE of the household is not theirs to read, nor a minor student's (the requests come
   * without the household data).
   */
  forStudent(ctx: SchoolContext, studentId: string): Promise<StudentTextbookLoans> {
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      const relation = await relationToStudent(tx, ctx, studentId, today);
      if (relation === 'teacher')
        throw forbidden(
          'not_your_student',
          'Prestiti e contributi li vedono famiglia e segreteria.',
        );
      const [loans, requests, aids] = await Promise.all([
        this.loanRows(tx, eq(textbookLoans.studentId, studentId)),
        this.rankedRequests(tx, eq(textbookLoanRequests.studentId, studentId), null),
        this.aidRows(tx, eq(textbookAids.studentId, studentId)),
      ]);
      const householdHidden =
        relation === 'self' && !(await this.isAdultStudent(tx, studentId, today));
      return {
        loans: loans.filter((l) => !l.cancellation),
        requests: requests
          .filter((r) => !r.cancellation)
          .map((r) => (householdHidden ? { ...r, iseeCents: null, dependentChildren: null } : r)),
        aids: aids.filter((a) => !a.cancellation),
      };
    });
  }

  /**
   * The requests matching `where`, each with its position in the ranking of its year among all the
   * live requests of that year (`onlyYear` when they are all of one year).
   */
  private async rankedRequests(
    tx: TenantTransaction,
    where: SQL | undefined,
    onlyYear: string | null,
  ): Promise<TextbookLoanRequest[]> {
    const rows = await tx
      .select({
        r: textbookLoanRequests,
        givenName: students.givenName,
        familyName: students.familyName,
      })
      .from(textbookLoanRequests)
      .innerJoin(students, eq(students.id, textbookLoanRequests.studentId))
      .where(where)
      .orderBy(asc(textbookLoanRequests.createdAt));
    if (rows.length === 0) return [];
    const years = onlyYear ? [onlyYear] : [...new Set(rows.map((x) => x.r.schoolYearId))];
    // The whole field of each year: a position means something only among all the requests.
    const field = await tx
      .select()
      .from(textbookLoanRequests)
      .where(
        and(
          inArray(textbookLoanRequests.schoolYearId, years),
          isNull(textbookLoanRequests.cancelledAt),
        ),
      );
    const levels = await this.levels(tx, field);
    const policy = await textbookLoanPolicyOf(tx);
    const ranking = new Map<
      string,
      { position: number | null; admitted: boolean; reason: string | null }
    >();
    for (const year of years) {
      const ranked = rankLoanRequests(
        field
          .filter((f) => f.schoolYearId === year)
          .map((f) => ({
            id: f.id,
            iseeCents: f.iseeCents,
            dependentChildren: f.dependentChildren,
            level: levels.get(`${f.studentId}:${f.schoolYearId}`) ?? null,
            submittedAt: f.createdAt.toISOString(),
          })),
        policy,
      );
      for (const r of ranked)
        ranking.set(r.request.id, { position: r.position, admitted: r.admitted, reason: r.reason });
    }
    const out = rows.map(({ r, givenName, familyName }) => {
      const rank = ranking.get(r.id);
      return {
        id: r.id,
        studentId: r.studentId,
        studentName: `${givenName} ${familyName}`,
        schoolYearId: r.schoolYearId,
        level: levels.get(`${r.studentId}:${r.schoolYearId}`) ?? null,
        iseeCents: r.iseeCents,
        dependentChildren: r.dependentChildren,
        notes: r.notes,
        submittedAt: r.createdAt.toISOString(),
        status: r.status,
        decisionNote: r.decisionNote,
        decidedAt: r.decidedAt?.toISOString() ?? null,
        position: rank?.position ?? null,
        admitted: rank?.admitted ?? false,
        notAdmittedReason: rank?.reason ?? null,
        cancellation: cancellationOf(r),
      };
    });
    // Ranked first, in their order; then those not admitted and the withdrawn ones.
    return out.sort(
      (a, b) =>
        (a.position ?? Number.MAX_SAFE_INTEGER) - (b.position ?? Number.MAX_SAFE_INTEGER) ||
        a.submittedAt.localeCompare(b.submittedAt),
    );
  }

  /** The year of course of each student in a class of the request's year. */
  private async levels(
    tx: TenantTransaction,
    requests: readonly { studentId: string; schoolYearId: string }[],
  ): Promise<Map<string, number | null>> {
    if (requests.length === 0) return new Map();
    const rows = await tx
      .select({
        studentId: enrollments.studentId,
        schoolYearId: classGroups.schoolYearId,
        level: classGroups.level,
      })
      .from(enrollments)
      .innerJoin(classGroups, eq(classGroups.id, enrollments.classGroupId))
      .where(
        and(
          inArray(enrollments.studentId, [...new Set(requests.map((r) => r.studentId))]),
          inArray(classGroups.schoolYearId, [...new Set(requests.map((r) => r.schoolYearId))]),
        ),
      )
      .orderBy(desc(enrollments.startsOn));
    const levels = new Map<string, number | null>();
    for (const r of rows) {
      const key = `${r.studentId}:${r.schoolYearId}`;
      if (!levels.has(key)) levels.set(key, r.level);
    }
    return levels;
  }

  private async loanRows(tx: TenantTransaction, where: SQL | undefined): Promise<TextbookLoan[]> {
    const today = todayInItaly();
    const rows = await tx
      .select({
        l: textbookLoans,
        c: textbookCopies,
        givenName: students.givenName,
        familyName: students.familyName,
      })
      .from(textbookLoans)
      .innerJoin(textbookCopies, eq(textbookCopies.id, textbookLoans.copyId))
      .innerJoin(students, eq(students.id, textbookLoans.studentId))
      .where(where)
      .orderBy(desc(textbookLoans.deliveredOn), asc(textbookCopies.title));
    return rows.map(({ l, c, givenName, familyName }) => ({
      id: l.id,
      copyId: l.copyId,
      isbn: c.isbn,
      title: c.title,
      inventoryNumber: c.inventoryNumber,
      studentId: l.studentId,
      studentName: `${givenName} ${familyName}`,
      schoolYearId: l.schoolYearId,
      requestId: l.requestId,
      deliveredOn: l.deliveredOn,
      conditionOut: l.conditionOut,
      dueOn: l.dueOn,
      returnedOn: l.returnedOn,
      conditionIn: l.conditionIn,
      returnNotes: l.returnNotes,
      overdue: !l.cancelledAt && isLoanOverdue(l, today),
      cancellation: cancellationOf(l),
    }));
  }

  private async aidRows(tx: TenantTransaction, where: SQL | undefined): Promise<TextbookAid[]> {
    const rows = await tx
      .select({ a: textbookAids, givenName: students.givenName, familyName: students.familyName })
      .from(textbookAids)
      .innerJoin(students, eq(students.id, textbookAids.studentId))
      .where(where)
      .orderBy(desc(textbookAids.receivedOn));
    return rows.map(({ a, givenName, familyName }) => ({
      id: a.id,
      studentId: a.studentId,
      studentName: `${givenName} ${familyName}`,
      schoolYearId: a.schoolYearId,
      kind: a.kind,
      amountCents: a.amountCents,
      source: a.source,
      receivedOn: a.receivedOn,
      reference: a.reference,
      cancellation: cancellationOf(a),
    }));
  }

  private async copy(tx: TenantTransaction, id: string) {
    const [row] = await tx.select().from(textbookCopies).where(eq(textbookCopies.id, id));
    if (!row) throw notFound('copy_not_found', 'Copia inesistente.');
    return row;
  }

  private async openLoanOf(tx: TenantTransaction, copyId: string): Promise<string | null> {
    const [row] = await tx
      .select({ id: textbookLoans.id })
      .from(textbookLoans)
      .where(
        and(
          eq(textbookLoans.copyId, copyId),
          isNull(textbookLoans.returnedOn),
          isNull(textbookLoans.cancelledAt),
        ),
      )
      .limit(1);
    return row?.id ?? null;
  }

  /** The latest school year of the school: the one books are asked for. */
  private async isAdultStudent(
    tx: TenantTransaction,
    studentId: string,
    today: string,
  ): Promise<boolean> {
    const [student] = await tx
      .select({ birthDate: students.birthDate })
      .from(students)
      .where(eq(students.id, studentId));
    return student !== undefined && isAdult(student.birthDate, today);
  }

  private async latestYear(tx: TenantTransaction): Promise<string> {
    const [row] = await tx
      .select({ id: schoolYears.id })
      .from(schoolYears)
      .orderBy(desc(schoolYears.startsOn))
      .limit(1);
    if (!row) throw unprocessable('no_school_year', 'La scuola non ha ancora un anno scolastico.');
    return row.id;
  }

  private async request(tx: TenantTransaction, id: string) {
    const [row] = await tx
      .select()
      .from(textbookLoanRequests)
      .where(eq(textbookLoanRequests.id, id));
    if (!row) throw notFound('request_not_found', 'Domanda inesistente.');
    return row;
  }

  private async loan(tx: TenantTransaction, id: string) {
    const [row] = await tx.select().from(textbookLoans).where(eq(textbookLoans.id, id));
    if (!row) throw notFound('loan_not_found', 'Prestito inesistente.');
    return row;
  }
}
