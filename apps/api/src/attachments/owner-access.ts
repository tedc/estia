import {
  assessments,
  attachments,
  communicationRecipients,
  communications,
  consentForms,
  consentRequests,
  homeworkAssignments,
  lessons,
  meetingMinutes,
  meetingMinutesPaperSignatures,
  protocolEntries,
  publicNotices,
  schoolDocuments,
  scrutinies,
  scrutinyBoardPaperSignatures,
  scrutinyMinutes,
  scrutinyMinutesPaperSignatures,
  staffRequests,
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
  hasCapability,
  isAdmin,
  requireClassReadAccess,
  requireClassTeacherAccess,
  requireCouncilChair,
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
          cancelledAt: staffRequests.cancelledAt,
        })
        .from(staffRequests)
        .where(eq(staffRequests.id, ownerId));
      if (!row) throw missing();
      const applicant = row.applicantId === ctx.userId;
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
      await requireCouncilChair(tx, ctx, row.classGroupId);
      if (upload && row.cancelledAt) throw paperCancelled();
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
