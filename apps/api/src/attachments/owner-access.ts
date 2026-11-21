import {
  assessments,
  attachments,
  attendanceEvents,
  classDaySheets,
  communicationRecipients,
  communications,
  consentForms,
  consentPaperAnswers,
  consentRequests,
  disciplinaryAppeals,
  disciplinaryMeasureDeliveries,
  disciplinaryMeasures,
  earlyExitRequests,
  evacuationRollCalls,
  homeworkAssignments,
  justifications,
  lessons,
  meetingMinutes,
  meetingMinutesPaperSignatures,
  pickupDelegations,
  protocolEntries,
  publicNotices,
  reportCardPaperReceipts,
  schoolDocuments,
  scrutinies,
  scrutinyBoardPaperSignatures,
  scrutinyMinutes,
  scrutinyMinutesPaperSignatures,
  staffRequests,
  standingPermissionRequests,
  studentPlans,
  substitutionSheets,
  type TenantTransaction,
  transparencyItems,
} from '@registro/db';
import { type AttachmentOwnerKind, paperAccess, planAccess } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { paperReaderOf } from '../agenda/papers';
import { isAlboReader } from '../albo/albo.service';
import { requireMeetingAccess } from '../bodies/bodies.service';
import {
  classOfStudent,
  hasCapability,
  isAdmin,
  requireClassReadAccess,
  requireClassRegisterAccess,
  requireClassTeacherAccess,
  requireCouncilChair,
  requireCouncilPaperRecorder,
  specialRelation,
  todayInItaly,
} from '../common/access';
import { forbidden, notFound, unprocessable } from '../common/api-errors';
import { guardedStudents } from '../common/guardians';
import { requireDocumentAccess } from '../documents/documents.service';
import { mayReadReserved } from '../protocol/reserved';
import type { SchoolContext } from '../school-context/school-context';
import { assessmentPaperPolicyOf } from '../school-settings/criteria';
import { decisionGroundOf } from '../staff-requests/decider';

export type OwnerAccess = 'read' | 'write';

/**
 * The owners whose files are special-category data (GDPR art. 9): plans, the receipts and the
 * appeals of disciplinary measures. Listing their files leaves a row in audit_log (SEC-10).
 */
export const SPECIAL_OWNER_KINDS: ReadonlySet<AttachmentOwnerKind> = new Set([
  'student_plan',
  'disciplinary_measure_delivery',
  'disciplinary_appeal',
]);

/** The student a special owner is about, for the audit row; null for any other owner. */
export async function specialOwnerStudent(
  tx: TenantTransaction,
  kind: AttachmentOwnerKind,
  ownerId: string,
): Promise<string | null> {
  const rows =
    kind === 'student_plan'
      ? await tx
          .select({ studentId: studentPlans.studentId })
          .from(studentPlans)
          .where(eq(studentPlans.id, ownerId))
      : kind === 'disciplinary_measure_delivery'
        ? await tx
            .select({ studentId: disciplinaryMeasures.studentId })
            .from(disciplinaryMeasureDeliveries)
            .innerJoin(
              disciplinaryMeasures,
              eq(disciplinaryMeasures.id, disciplinaryMeasureDeliveries.measureId),
            )
            .where(eq(disciplinaryMeasureDeliveries.id, ownerId))
        : kind === 'disciplinary_appeal'
          ? await tx
              .select({ studentId: disciplinaryMeasures.studentId })
              .from(disciplinaryAppeals)
              .innerJoin(
                disciplinaryMeasures,
                eq(disciplinaryMeasures.id, disciplinaryAppeals.measureId),
              )
              .where(eq(disciplinaryAppeals.id, ownerId))
          : [];
  return rows[0]?.studentId ?? null;
}

const missing = () => notFound('attachment_owner_not_found', 'L’atto a cui allegare non esiste.');
const denied = () =>
  forbidden('attachment_access_denied', 'Non puoi vedere o allegare a questo atto.');

const approvedAct = () =>
  unprocessable(
    'act_approved',
    'L’atto è approvato: i suoi allegati non si aggiungono né si ritirano.',
  );

const paperCancelled = () =>
  unprocessable(
    'paper_signature_cancelled',
    'La firma su carta è stata annullata: registra di nuovo il foglio firmato, poi allegalo.',
  );

/**
 * The permission on a file is the permission on the act it is attached to: this decides, for
 * each kind of act, who may read (download) and who may write (attach, withdraw). An upload passes its fingerprint,
 * for the acts that accept only a given file.
 */
export async function requireOwnerAccess(
  tx: TenantTransaction,
  ctx: SchoolContext,
  kind: AttachmentOwnerKind,
  ownerId: string,
  mode: OwnerAccess,
  upload?: { sha256: string },
): Promise<void> {
  const today = todayInItaly();
  switch (kind) {
    case 'communication': {
      const [row] = await tx.select().from(communications).where(eq(communications.id, ownerId));
      if (!row) throw missing();
      if (isAdmin(ctx) || row.authorId === ctx.userId) return;
      if (mode === 'write') throw denied();
      const [receipt] = await tx
        .select()
        .from(communicationRecipients)
        .where(
          and(
            eq(communicationRecipients.communicationId, ownerId),
            eq(communicationRecipients.userId, ctx.userId),
          ),
        );
      if (receipt) return;
      throw denied();
    }
    case 'homework': {
      const [row] = await tx
        .select({ classGroupId: lessons.classGroupId, assignedBy: homeworkAssignments.assignedBy })
        .from(homeworkAssignments)
        .innerJoin(lessons, eq(lessons.id, homeworkAssignments.lessonId))
        .where(eq(homeworkAssignments.id, ownerId));
      if (!row) throw missing();
      if (mode === 'write') {
        if (row.assignedBy === ctx.userId || isAdmin(ctx)) return;
        throw denied();
      }
      return requireClassReadAccess(tx, ctx, row.classGroupId, today);
    }
    case 'consent_form': {
      const [row] = await tx.select().from(consentForms).where(eq(consentForms.id, ownerId));
      if (!row) throw missing();
      if (isAdmin(ctx) || row.createdBy === ctx.userId) return;
      if (mode === 'write') throw denied();
      const requests = await tx
        .select({ studentId: consentRequests.studentId })
        .from(consentRequests)
        .where(eq(consentRequests.formId, ownerId));
      const mine = await guardedStudents(
        tx,
        ctx.userId,
        requests.map((r) => r.studentId),
        'record',
        today,
      );
      if (mine.size > 0) return;
      throw denied();
    }
    case 'student_plan': {
      const [row] = await tx.select().from(studentPlans).where(eq(studentPlans.id, ownerId));
      if (!row) throw missing();
      const access = planAccess(await specialRelation(tx, ctx, row.studentId, today), row.kind);
      if (access === 'write' || (access === 'read' && mode === 'read')) return;
      throw denied();
    }
    case 'school_document': {
      const [doc] = await tx.select().from(schoolDocuments).where(eq(schoolDocuments.id, ownerId));
      if (!doc) throw missing();
      await requireDocumentAccess(tx, ctx, doc, mode);
      // An approved document is an act: its files are neither added nor withdrawn.
      if (mode === 'write' && doc.status === 'approved') throw approvedAct();
      // A cancelled document takes nothing more (DOC-3).
      if (mode === 'write' && doc.cancelledAt)
        throw unprocessable('document_cancelled', 'Il documento è annullato: non si modifica più.');
      return;
    }
    case 'meeting_minutes': {
      const [row] = await tx.select().from(meetingMinutes).where(eq(meetingMinutes.id, ownerId));
      if (!row) throw missing();
      await requireMeetingAccess(tx, ctx, row.meetingId, mode);
      if (mode === 'write' && row.approvedAt) throw approvedAct();
      return;
    }
    case 'scrutiny_minutes': {
      const [row] = await tx
        .select({ classGroupId: scrutinies.classGroupId, approvedAt: scrutinyMinutes.approvedAt })
        .from(scrutinyMinutes)
        .innerJoin(scrutinies, eq(scrutinies.id, scrutinyMinutes.scrutinyId))
        .where(eq(scrutinyMinutes.id, ownerId));
      if (!row) throw missing();
      if (mode === 'write') {
        await requireCouncilChair(tx, ctx, row.classGroupId);
        if (row.approvedAt) throw approvedAct();
        return;
      }
      return requireClassTeacherAccess(tx, ctx, row.classGroupId, today);
    }
    case 'protocol_entry': {
      const [row] = await tx
        .select({
          cancelledAt: protocolEntries.cancelledAt,
          documentSha256: protocolEntries.documentSha256,
          reserved: protocolEntries.reserved,
          reservedFor: protocolEntries.reservedFor,
          registeredBy: protocolEntries.registeredBy,
        })
        .from(protocolEntries)
        .where(eq(protocolEntries.id, ownerId));
      if (!row) throw missing();
      const reader =
        hasCapability(ctx, 'protocol.register') || hasCapability(ctx, 'protocol.cancel');
      // A reserved entry's document is for who may read the entry.
      if (!reader || !mayReadReserved(ctx, row)) throw denied();
      if (mode === 'read') return;
      if (!hasCapability(ctx, 'protocol.register')) throw denied();
      // The file of an entry is its registered document: attached once it matches, never withdrawn.
      if (!upload)
        throw unprocessable(
          'registered_document_kept',
          'Il documento registrato a protocollo non si ritira.',
        );
      if (row.cancelledAt)
        throw unprocessable('protocol_entry_cancelled', 'La registrazione è stata annullata.');
      if (row.documentSha256 !== upload.sha256)
        throw unprocessable(
          'not_the_registered_document',
          'Il file non ha l’impronta registrata a protocollo.',
        );
      return;
    }
    case 'public_notice': {
      const [row] = await tx
        .select({
          cancelledAt: publicNotices.cancelledAt,
          documentSha256: publicNotices.documentSha256,
        })
        .from(publicNotices)
        .where(eq(publicNotices.id, ownerId));
      if (!row) throw missing();
      if (!isAlboReader(ctx)) throw denied();
      if (mode === 'read') return;
      if (!hasCapability(ctx, 'albo.publish')) throw denied();
      // The file of an act is its published document: attached once it matches, never withdrawn.
      if (!upload)
        throw unprocessable('published_document_kept', 'Il documento pubblicato non si ritira.');
      if (row.cancelledAt)
        throw unprocessable('notice_cancelled', 'La pubblicazione è stata annullata.');
      if (row.documentSha256 !== upload.sha256)
        throw unprocessable(
          'not_the_published_document',
          'Il file non ha l’impronta dichiarata alla pubblicazione.',
        );
      const [existing] = await tx
        .select({ id: attachments.id })
        .from(attachments)
        .where(and(eq(attachments.ownerKind, 'public_notice'), eq(attachments.ownerId, ownerId)));
      if (existing)
        throw unprocessable('notice_document_present', 'L’atto ha già il suo documento.');
      return;
    }
    case 'public_notice_original': {
      const [row] = await tx
        .select({
          cancelledAt: publicNotices.cancelledAt,
          originalSha256: publicNotices.originalSha256,
        })
        .from(publicNotices)
        .where(eq(publicNotices.id, ownerId));
      if (!row) throw missing();
      // The unredacted original: the office that publishes and who answers for publication.
      if (!isAlboReader(ctx)) throw denied();
      if (mode === 'read') return;
      if (!hasCapability(ctx, 'albo.publish')) throw denied();
      if (!upload)
        throw unprocessable('published_document_kept', 'Il documento pubblicato non si ritira.');
      if (row.cancelledAt)
        throw unprocessable('notice_cancelled', 'La pubblicazione è stata annullata.');
      if (!row.originalSha256 || row.originalSha256 !== upload.sha256)
        throw unprocessable(
          'not_the_declared_original',
          'Il file non ha l’impronta dell’originale dichiarata alla pubblicazione.',
        );
      return;
    }
    case 'assessment': {
      const [row] = await tx
        .select({
          teacherId: assessments.teacherId,
          classGroupId: assessments.classGroupId,
          cancelledAt: assessments.cancelledAt,
          papersReleasedAt: assessments.papersReleasedAt,
        })
        .from(assessments)
        .where(eq(assessments.id, ownerId));
      if (!row) throw missing();
      // The paper of a test never reaches the class before its teacher releases it (PRV-1).
      const access = paperAccess(
        await paperReaderOf(tx, ctx, row, today),
        row.papersReleasedAt !== null,
        await assessmentPaperPolicyOf(tx),
      );
      if (access === 'none' || (access === 'read' && mode === 'write')) throw denied();
      if (mode === 'write' && upload && row.cancelledAt)
        throw unprocessable(
          'assessment_cancelled',
          'La verifica è stata annullata: non si allegano altri file.',
        );
      return;
    }
    case 'staff_request': {
      const [row] = await tx
        .select({
          applicantId: staffRequests.applicantId,
          deciderRole: staffRequests.deciderRole,
          status: staffRequests.status,
          channel: staffRequests.channel,
          cancelledAt: staffRequests.cancelledAt,
        })
        .from(staffRequests)
        .where(eq(staffRequests.id, ownerId));
      if (!row) throw missing();
      const applicant = row.applicantId === ctx.userId;
      // A request handed in on paper (HYB-9): the office that records it keeps the scan of the
      // form (and of the decision written on it), optional, also after the decision.
      if (row.channel === 'paper' && !applicant && hasCapability(ctx, 'staff.admin')) {
        if (mode === 'write' && upload && row.cancelledAt)
          throw unprocessable('request_withdrawn', 'La domanda è stata annullata.');
        return;
      }
      // Reserved as the request's protocol entry: the applicant and who decides it (the role the
      // school's choice fixed on the request), not the office nor the other staff.
      if (mode === 'read') {
        if (applicant || (await decisionGroundOf(tx, ctx, row, today)).ground) return;
        throw denied();
      }
      // The applicant documents his own request while it waits for the decision.
      if (!applicant) throw denied();
      if (row.cancelledAt) throw unprocessable('request_withdrawn', 'La domanda è stata ritirata.');
      if (row.status !== 'pending')
        throw unprocessable('already_decided', 'La domanda è già stata decisa.');
      return;
    }
    case 'consent_paper_answer': {
      const [row] = await tx
        .select({ id: consentPaperAnswers.id })
        .from(consentPaperAnswers)
        .where(eq(consentPaperAnswers.id, ownerId));
      if (!row) throw missing();
      // The scanned slip carries the signatures of the family: for the office who recorded it
      // (HYB-2); the families and the teachers see the answer, not the sheet.
      if (isAdmin(ctx)) return;
      throw denied();
    }
    case 'disciplinary_measure_delivery': {
      const [row] = await tx
        .select({
          studentId: disciplinaryMeasures.studentId,
          cancelledAt: disciplinaryMeasureDeliveries.cancelledAt,
        })
        .from(disciplinaryMeasureDeliveries)
        .innerJoin(
          disciplinaryMeasures,
          eq(disciplinaryMeasures.id, disciplinaryMeasureDeliveries.measureId),
        )
        .where(eq(disciplinaryMeasureDeliveries.id, ownerId));
      if (!row) throw missing();
      // The receipt signed by the family (HYB-8): seen like the measure, attached by who keeps
      // the special data while it stands.
      if (mode === 'read') {
        await specialRelation(tx, ctx, row.studentId, today);
        return;
      }
      if (!hasCapability(ctx, 'students.special')) throw denied();
      if (row.cancelledAt)
        throw unprocessable('delivery_cancelled', 'La consegna è stata annullata.');
      return;
    }
    case 'disciplinary_appeal': {
      const [row] = await tx
        .select({ studentId: disciplinaryMeasures.studentId, via: disciplinaryAppeals.via })
        .from(disciplinaryAppeals)
        .innerJoin(disciplinaryMeasures, eq(disciplinaryMeasures.id, disciplinaryAppeals.measureId))
        .where(eq(disciplinaryAppeals.id, ownerId));
      if (!row) throw missing();
      // The paper or PEC of an appeal recorded by the office (HYB-8): seen like the measure.
      if (mode === 'read') {
        await specialRelation(tx, ctx, row.studentId, today);
        return;
      }
      if (!hasCapability(ctx, 'students.special') || row.via === 'register') throw denied();
      return;
    }
    case 'substitution_sheet': {
      const [row] = await tx
        .select({ id: substitutionSheets.id })
        .from(substitutionSheets)
        .where(eq(substitutionSheets.id, ownerId));
      if (!row) throw missing();
      // The signed sheet of the day's substitutions: names, classes and hours, never why someone
      // is absent. For the office and the presidenza, who mark it in the register (SUB-7).
      if (isAdmin(ctx)) return;
      throw denied();
    }
    case 'circular_sheet': {
      const [row] = await tx
        .select({ number: communications.number, adhesionKind: communications.adhesionKind })
        .from(communications)
        .where(eq(communications.id, ownerId));
      if (!row || row.number === null) throw missing();
      // The signed sheet of a circular (HYB-3): names and signatures of the recipients, for the
      // office and the presidenza who record it; a strike's carries who strikes, for who manages
      // the personnel only.
      if (!isAdmin(ctx) && !hasCapability(ctx, 'circulars.draft')) throw denied();
      if (row.adhesionKind === 'strike' && !hasCapability(ctx, 'staff.admin')) throw denied();
      return;
    }
    case 'justification': {
      const [row] = await tx
        .select({ justification: justifications, event: attendanceEvents })
        .from(justifications)
        .innerJoin(attendanceEvents, eq(attendanceEvents.id, justifications.attendanceEventId))
        .where(eq(justifications.id, ownerId));
      if (!row) throw missing();
      // The scan of the booklet page or the signed form (HYB-4): it may speak of health, so for
      // the teachers of the class and the office, never the other families.
      const classGroupId = await classOfStudent(tx, row.event.studentId, row.event.date);
      if (!classGroupId) throw denied();
      await requireClassRegisterAccess(tx, ctx, classGroupId, row.event.date);
      if (mode === 'read') return;
      if (row.justification.channel !== 'paper')
        throw unprocessable(
          'justification_not_on_paper',
          'Si allega la scansione solo a una giustificazione dal libretto o dal modulo.',
        );
      if (upload && row.justification.cancelledAt)
        throw unprocessable('justification_cancelled', 'La giustificazione è stata annullata.');
      return;
    }
    case 'pickup_delegation': {
      const [row] = await tx
        .select({ studentId: pickupDelegations.studentId })
        .from(pickupDelegations)
        .where(eq(pickupDelegations.id, ownerId));
      if (!row) throw missing();
      // The paper form with the copy of the delegate's identity document (HYB-5): personal data.
      // The office attaches it; who checks the exit reads it: the office and the class teachers.
      if (isAdmin(ctx)) return;
      if (mode === 'write') throw denied();
      return requireStudentClassTeacher(tx, ctx, row.studentId, today);
    }
    case 'standing_permission_request': {
      const [row] = await tx
        .select({ id: standingPermissionRequests.id })
        .from(standingPermissionRequests)
        .where(eq(standingPermissionRequests.id, ownerId));
      if (!row) throw missing();
      // The paper request signed by the family (HYB-5): for the office and the presidenza.
      if (isAdmin(ctx)) return;
      throw denied();
    }
    case 'early_exit_request': {
      const [row] = await tx
        .select({ studentId: earlyExitRequests.studentId, date: earlyExitRequests.date })
        .from(earlyExitRequests)
        .where(eq(earlyExitRequests.id, ownerId));
      if (!row) throw missing();
      // The libretto signed by the family (HYB-5): the office and the class teachers that day,
      // who may also record it.
      if (isAdmin(ctx)) return;
      return requireStudentClassTeacher(tx, ctx, row.studentId, row.date);
    }
    case 'meeting_attendance_sheet':
      // The signed attendance sheet of a meeting (HYB-7): read like the meeting, attached by who
      // keeps the attendance and the minutes. The owner is the meeting.
      return requireMeetingAccess(tx, ctx, ownerId, mode);
    case 'meeting_minutes_paper': {
      // The minutes signed on paper, scanned (HYB-7): the owner is the paper record.
      const [row] = await tx
        .select({
          meetingId: meetingMinutes.meetingId,
          cancelledAt: meetingMinutesPaperSignatures.cancelledAt,
        })
        .from(meetingMinutesPaperSignatures)
        .innerJoin(meetingMinutes, eq(meetingMinutes.id, meetingMinutesPaperSignatures.minutesId))
        .where(eq(meetingMinutesPaperSignatures.id, ownerId));
      if (!row) throw missing();
      await requireMeetingAccess(tx, ctx, row.meetingId, mode);
      if (mode === 'write' && upload && row.cancelledAt) throw paperCancelled();
      return;
    }
    case 'scrutiny_minutes_paper':
    case 'scrutiny_board_paper': {
      const [row] =
        kind === 'scrutiny_minutes_paper'
          ? await tx
              .select({
                classGroupId: scrutinies.classGroupId,
                cancelledAt: scrutinyMinutesPaperSignatures.cancelledAt,
              })
              .from(scrutinyMinutesPaperSignatures)
              .innerJoin(
                scrutinyMinutes,
                eq(scrutinyMinutes.id, scrutinyMinutesPaperSignatures.minutesId),
              )
              .innerJoin(scrutinies, eq(scrutinies.id, scrutinyMinutes.scrutinyId))
              .where(eq(scrutinyMinutesPaperSignatures.id, ownerId))
          : await tx
              .select({
                classGroupId: scrutinies.classGroupId,
                cancelledAt: scrutinyBoardPaperSignatures.cancelledAt,
              })
              .from(scrutinyBoardPaperSignatures)
              .innerJoin(scrutinies, eq(scrutinies.id, scrutinyBoardPaperSignatures.scrutinyId))
              .where(eq(scrutinyBoardPaperSignatures.id, ownerId));
      if (!row) throw missing();
      // Signed on paper, scanned (HYB-7): read by the council, attached by who records it.
      if (mode === 'read') return requireClassTeacherAccess(tx, ctx, row.classGroupId, today);
      await requireCouncilPaperRecorder(tx, ctx, row.classGroupId);
      if (upload && row.cancelledAt) throw paperCancelled();
      return;
    }
    case 'report_card_receipt': {
      const [row] = await tx
        .select({ id: reportCardPaperReceipts.id })
        .from(reportCardPaperReceipts)
        .where(eq(reportCardPaperReceipts.id, ownerId));
      if (!row) throw missing();
      // The pagella handed over and signed, scanned (HYB-10): grades of a student and a
      // guardian's signature. For the office and the presidenza, who record it.
      if (isAdmin(ctx)) return;
      throw denied();
    }
    case 'class_day_sheet': {
      const [row] = await tx
        .select({ classGroupId: classDaySheets.classGroupId, date: classDaySheets.date })
        .from(classDaySheets)
        .where(eq(classDaySheets.id, ownerId));
      if (!row) throw missing();
      // The class's sheet of the day signed on paper (HYB-11): the office records and attaches
      // it; who keeps the class register that day reads it.
      if (isAdmin(ctx)) return;
      if (mode === 'write') throw denied();
      await requireClassRegisterAccess(tx, ctx, row.classGroupId, row.date);
      return;
    }
    case 'evacuation_roll_call': {
      const [row] = await tx
        .select({
          classGroupId: evacuationRollCalls.classGroupId,
          date: evacuationRollCalls.date,
          cancelledAt: evacuationRollCalls.cancelledAt,
        })
        .from(evacuationRollCalls)
        .where(eq(evacuationRollCalls.id, ownerId));
      if (!row) throw missing();
      // The ticked evacuation sheet (HYB-11): attached by the office, read by the class's teachers.
      if (mode === 'read') {
        if (isAdmin(ctx)) return;
        await requireClassRegisterAccess(tx, ctx, row.classGroupId, row.date);
        return;
      }
      if (!isAdmin(ctx)) throw denied();
      if (upload && row.cancelledAt)
        throw unprocessable('roll_call_cancelled', 'L’appello è stato annullato.');
      return;
    }
    case 'transparency_item': {
      const [row] = await tx
        .select({ cancelledAt: transparencyItems.cancelledAt })
        .from(transparencyItems)
        .where(eq(transparencyItems.id, ownerId));
      if (!row) throw missing();
      if (!isAlboReader(ctx)) throw denied();
      if (mode === 'read') return;
      if (!hasCapability(ctx, 'albo.publish')) throw denied();
      if (upload && row.cancelledAt)
        throw unprocessable('transparency_item_cancelled', 'Il contenuto è stato ritirato.');
      return;
    }
  }
}

/** A teacher of the class the student is enrolled in on `date`; anyone else is refused. */
async function requireStudentClassTeacher(
  tx: TenantTransaction,
  ctx: SchoolContext,
  studentId: string,
  date: string,
): Promise<void> {
  const classGroupId = await classOfStudent(tx, studentId, date);
  if (!classGroupId) throw denied();
  await requireClassTeacherAccess(tx, ctx, classGroupId, date).catch(() => {
    throw denied();
  });
}
