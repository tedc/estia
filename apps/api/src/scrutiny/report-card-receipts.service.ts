import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  RecordReportCardPaperReceipt,
  ReportCardReceipts,
} from '@registro/contracts';
import {
  guardianships,
  reportCardAcknowledgements,
  reportCardPaperReceipts,
  scrutinies,
  scrutinyStudents,
  students,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  type AcknowledgementRefusal,
  checkReportCardAcknowledgement,
  checkReportCardPaperReceipt,
  isAdult,
  newId,
  type PaperReceiptRefusal,
  type PaperRecordRefusal,
  paperInUse,
  reportCardReceiptProgress,
  reportCardReceiptSummary,
} from '@registro/domain';
import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  isAdmin,
  relationToStudent,
  requireAnyRole,
  teachesClass,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden, notFound, unprocessable } from '../common/api-errors';
import { requirePaperRecord } from '../common/paper-records';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { schoolMeetingReportCardPolicy } from '../school-settings/criteria';
import { receiptTraces, standingPaperReceipt, traceOf } from './report-card-receipts';

const ACKNOWLEDGEMENT_REFUSALS: Record<AcknowledgementRefusal, string> = {
  register_receipt_not_used:
    'La scuola consegna la pagella su carta: la firma si raccoglie in segreteria.',
  scrutiny_open: 'La pagella c’è solo a scrutinio chiuso.',
  already_acknowledged: 'Hai già confermato la presa visione di questa pagella.',
};
const PAPER_REFUSALS: Record<PaperRecordRefusal | PaperReceiptRefusal, string> = {
  paper_not_used:
    'La scuola raccoglie la presa visione della pagella solo nel registro: la consegna su carta non si registra.',
  already_marked:
    'La consegna di questa pagella è già registrata: se è sbagliata, annullala con il motivo e registrala di nuovo.',
  scrutiny_open: 'La pagella c’è solo a scrutinio chiuso.',
  signed_on_in_future: 'La data della firma non può essere dopo oggi.',
  signed_on_too_early: 'La data della firma non può essere prima della chiusura dello scrutinio.',
};

/**
 * The receipt of the pagella between paper and register (HYB-10): the family confirms in the
 * register that it has seen it, the office records it handed over and signed by a guardian
 * (cancelled with a reason, never deleted, the scan attached), and the class summary says who
 * is missing. The school chooses which forms count (`MEETING_REPORT_CARDS`).
 */
@Injectable()
export class ReportCardReceiptsService {
  constructor(private readonly actions: SchoolActions) {}

  /** A guardian, or the student of age, confirms in the register: once per person. */
  acknowledge(ctx: SchoolContext, scrutinyId: string, studentId: string): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const { scrutiny } = await this.pagellaOf(tx, scrutinyId, studentId);
      const relation = await relationToStudent(tx, ctx, studentId, todayInItaly());
      const [student] = await tx
        .select({ birthDate: students.birthDate })
        .from(students)
        .where(eq(students.id, studentId));
      const family =
        relation === 'guardian' ||
        (relation === 'self' && !!student && isAdult(student.birthDate, todayInItaly()));
      if (!family)
        throw forbidden(
          'family_required',
          'La presa visione della pagella la conferma un genitore o lo studente maggiorenne.',
        );
      const [mine] = await tx
        .select({ id: reportCardAcknowledgements.id })
        .from(reportCardAcknowledgements)
        .where(
          and(
            eq(reportCardAcknowledgements.scrutinyId, scrutinyId),
            eq(reportCardAcknowledgements.studentId, studentId),
            eq(reportCardAcknowledgements.acknowledgedBy, ctx.userId),
          ),
        );
      const check = checkReportCardAcknowledgement(
        (await schoolMeetingReportCardPolicy(tx)).reportCardReceipt,
        { closed: scrutiny.closedAt !== null, acknowledgedByMe: !!mine },
      );
      if (!check.ok) throw unprocessable(check.reason, ACKNOWLEDGEMENT_REFUSALS[check.reason]);
      const id = newId('reportCardAcknowledgement');
      await tx.insert(reportCardAcknowledgements).values({
        id,
        schoolId: ctx.schoolId,
        scrutinyId,
        studentId,
        acknowledgedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'report_card.acknowledge',
          targetId: id,
          details: { scrutinyId, studentId },
        },
      };
    });
  }

  /**
   * The office records the pagella handed over and signed on paper: which guardian signed (or
   * the student of age) and the date on the sheet; who recorded it and when go in the row.
   */
  recordPaper(
    ctx: SchoolContext,
    scrutinyId: string,
    studentId: string,
    input: RecordReportCardPaperReceipt,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const { scrutiny, student } = await this.pagellaOf(tx, scrutinyId, studentId);
      const today = todayInItaly();
      const check = checkReportCardPaperReceipt(
        (await schoolMeetingReportCardPolicy(tx)).reportCardReceipt,
        {
          closedOn: scrutiny.closedAt ? todayInItaly(scrutiny.closedAt) : null,
          signedOn: input.signedOn,
          today,
          marked: !!(await standingPaperReceipt(tx, scrutinyId, studentId)),
        },
      );
      requirePaperRecord(check, PAPER_REFUSALS);
      const [guardian] = await tx
        .select({ id: guardianships.id })
        .from(guardianships)
        .where(
          and(
            eq(guardianships.studentId, studentId),
            eq(guardianships.userId, input.guardianId),
            eq(guardianships.accessDenied, false),
          ),
        );
      const selfOfAge =
        student.userId === input.guardianId && isAdult(student.birthDate, input.signedOn);
      if (!guardian && !selfOfAge)
        throw unprocessable(
          'not_a_guardian',
          'Firma la consegna un genitore o tutore dello studente, o lo studente maggiorenne.',
        );
      const id = newId('reportCardPaperReceipt');
      await tx.insert(reportCardPaperReceipts).values({
        id,
        schoolId: ctx.schoolId,
        scrutinyId,
        studentId,
        guardianId: input.guardianId,
        signedOn: input.signedOn,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'report_card.paper_receipt',
          targetId: id,
          details: { scrutinyId, studentId, ...input },
        },
      };
    });
  }

  /** A wrong record is cancelled with a reason, never deleted; then it may be recorded again. */
  cancelPaper(
    ctx: SchoolContext,
    scrutinyId: string,
    studentId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const standing = await standingPaperReceipt(tx, scrutinyId, studentId);
      if (!standing)
        throw notFound(
          'paper_receipt_not_found',
          'Non c’è una consegna su carta registrata per questa pagella.',
        );
      await tx
        .update(reportCardPaperReceipts)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(reportCardPaperReceipts.id, standing.id));
      return {
        result: { id: standing.id },
        record: {
          action: 'report_card.paper_receipt_cancel',
          targetId: standing.id,
          details: { scrutinyId, studentId, ...input },
        },
      };
    });
  }

  /**
   * The class summary: for each student of the scrutinio, where the pagella was received (in the
   * register, on paper) or that it is missing. For the presidenza, the office and the teachers of
   * the class.
   */
  classReceipts(ctx: SchoolContext, scrutinyId: string): Promise<ReportCardReceipts> {
    return this.actions.read(ctx, async (tx) => {
      const [scrutiny] = await tx.select().from(scrutinies).where(eq(scrutinies.id, scrutinyId));
      if (!scrutiny) throw notFound('scrutiny_not_found', 'Scrutinio inesistente.');
      if (
        !isAdmin(ctx) &&
        !(await teachesClass(tx, ctx.userId, scrutiny.classGroupId, todayInItaly()))
      )
        throw forbidden('not_your_class', 'Non segui questa classe.');
      const channel = (await schoolMeetingReportCardPolicy(tx)).reportCardReceipt;
      const rows = await tx
        .select({
          studentId: students.id,
          givenName: students.givenName,
          familyName: students.familyName,
        })
        .from(scrutinyStudents)
        .innerJoin(students, eq(students.id, scrutinyStudents.studentId))
        .where(eq(scrutinyStudents.scrutinyId, scrutinyId))
        .orderBy(asc(students.familyName), asc(students.givenName));
      const traces = await receiptTraces(
        tx,
        [scrutinyId],
        rows.map((r) => r.studentId),
      );
      const people = [
        ...new Set([
          ...traces.acknowledgements.map((a) => a.acknowledgedBy),
          ...traces.papers.map((p) => p.guardianId),
        ]),
      ];
      const names = new Map(
        (people.length
          ? await tx
              .select({ id: users.id, name: users.displayName })
              .from(users)
              .where(inArray(users.id, people))
          : []
        ).map((u) => [u.id, u.name]),
      );
      const list = rows.map((r) => {
        const { acknowledgement, paper } = traceOf(traces, scrutinyId, r.studentId);
        return {
          ...r,
          progress: reportCardReceiptProgress(
            {
              acknowledgedAt: acknowledgement?.createdAt.toISOString() ?? null,
              paperAt: paper?.createdAt.toISOString() ?? null,
            },
            channel,
          ),
          acknowledgement: acknowledgement
            ? {
                byName: names.get(acknowledgement.acknowledgedBy) ?? '',
                at: acknowledgement.createdAt.toISOString(),
              }
            : null,
          paper: paper
            ? {
                id: paper.id,
                recordedAt: paper.createdAt.toISOString(),
                recordedBy: paper.recordedBy,
                guardianId: paper.guardianId,
                guardianName: names.get(paper.guardianId) ?? '',
                signedOn: paper.signedOn,
              }
            : null,
        };
      });
      return {
        scrutinyId,
        closedAt: scrutiny.closedAt?.toISOString() ?? null,
        channel,
        signatureColumn: paperInUse(channel),
        summary: reportCardReceiptSummary(list.map((s) => s.progress)),
        students: list,
      };
    });
  }

  /** The scrutinio and the student in it: a pagella that exists. */
  private async pagellaOf(tx: TenantTransaction, scrutinyId: string, studentId: string) {
    const [scrutiny] = await tx.select().from(scrutinies).where(eq(scrutinies.id, scrutinyId));
    if (!scrutiny) throw notFound('scrutiny_not_found', 'Scrutinio inesistente.');
    const [row] = await tx
      .select({ student: students })
      .from(scrutinyStudents)
      .innerJoin(students, eq(students.id, scrutinyStudents.studentId))
      .where(
        and(eq(scrutinyStudents.scrutinyId, scrutinyId), eq(scrutinyStudents.studentId, studentId)),
      );
    if (!row)
      throw notFound('scrutiny_student_not_found', 'Studente non presente nello scrutinio.');
    return { scrutiny, student: row.student };
  }
}
