import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  ConsentPaperSigners,
  CreatedResponse,
  RecordPaperConsent,
} from '@registro/contracts';
import {
  consentForms,
  consentPaperAnswers,
  consentRequests,
  consentResponses,
  students,
  type TenantTransaction,
} from '@registro/db';
import { checkPaperConsent, isAdult, newId, requiredGuardianSignatures } from '@registro/domain';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { ADMIN_ROLES, requireAnyRole, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { notFound } from '../common/api-errors';
import { cancelStandingPaperRecord, requirePaperRecord } from '../common/paper-records';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { consentAnswerChannelOf } from '../school-settings/criteria';
import { eligibleGuardians, PAPER_ANSWERS } from './consent-paper';

const PAPER_REFUSALS = {
  paper_not_used: 'La scuola raccoglie le risposte ai moduli solo nel registro.',
  already_marked:
    'C’è già una risposta: per registrare il tagliando si annulla o si revoca prima quella.',
  form_withdrawn: 'Il modulo è stato ritirato.',
  signed_in_future: 'La data del foglio non può essere futura.',
  signed_before_form: 'La data del foglio è precedente alla pubblicazione del modulo.',
  signed_after_deadline: 'Il foglio è stato firmato dopo la scadenza del modulo.',
  signer_not_respondent:
    'Firma un genitore o tutore che può agire per lo studente; per uno studente maggiorenne firma lo studente.',
  same_guardian_twice: 'Le due firme devono essere di due genitori diversi.',
  second_signature_required:
    'Il modulo chiede la firma di entrambi i genitori: indica anche il secondo.',
} as const;

/**
 * Forms on paper (HYB-2): the office records the slip a family signed and handed in, with the date
 * written on it and who signed; it counts as the answer in the register (`respondent_role` =
 * `paper`), also for the authorised participants of a trip. Cancelled with a reason, never deleted.
 */
@Injectable()
export class ConsentPaperService {
  constructor(private readonly actions: SchoolActions) {}

  /**
   * Who may sign the slip of a student: the student of age, or the guardians who may act, on the
   * date written on the sheet (today by default), as `record` judges it.
   */
  signers(ctx: SchoolContext, requestId: string, on?: string): Promise<ConsentPaperSigners> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const { form, student } = await this.request(tx, requestId);
      const signedOn = on ?? todayInItaly();
      const adult = isAdult(student.birthDate, signedOn);
      const guardians = adult ? [] : await eligibleGuardians(tx, student.id, signedOn);
      return {
        studentIsAdult: adult,
        guardians,
        signaturesToAccept: adult
          ? 1
          : requiredGuardianSignatures({
              allGuardians: form.allGuardians,
              answer: 'accepted',
              eligibleGuardians: guardians.length,
            }),
      };
    });
  }

  record(
    ctx: SchoolContext,
    requestId: string,
    input: RecordPaperConsent,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write<CreatedResponse>(ctx, async (tx) => {
      // The family answering in the register at the same moment must not make a second answer.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`consent:${requestId}`}))`);
      const { form, student } = await this.request(tx, requestId);
      const standing = await tx
        .select({ id: consentResponses.id })
        .from(consentResponses)
        .where(
          and(eq(consentResponses.requestId, requestId), isNull(consentResponses.cancelledAt)),
        );
      const studentIsAdult = isAdult(student.birthDate, input.signedOn);
      const eligible = studentIsAdult
        ? []
        : await eligibleGuardians(tx, student.id, input.signedOn);
      requirePaperRecord(
        checkPaperConsent(await consentAnswerChannelOf(tx), {
          on: todayInItaly(),
          signedOn: input.signedOn,
          publishedOn: todayInItaly(form.createdAt),
          deadline: form.deadline,
          formWithdrawn: form.cancelledAt !== null,
          alreadyAnswered: standing.length > 0,
          allGuardians: form.allGuardians,
          answer: input.answer,
          studentIsAdult,
          signer: input.signer,
          guardianIds: input.guardianIds,
          eligibleGuardianIds: eligible.map((g) => g.id),
        }),
        PAPER_REFUSALS,
      );
      const responseId = newId('consentResponse');
      await tx.insert(consentResponses).values({
        id: responseId,
        schoolId: ctx.schoolId,
        requestId,
        answer: input.answer,
        respondedBy: ctx.userId,
        respondentRole: 'paper',
      });
      const id = newId('consentPaperAnswer');
      await tx.insert(consentPaperAnswers).values({
        id,
        schoolId: ctx.schoolId,
        responseId,
        requestId,
        signedOn: input.signedOn,
        signer: input.signer,
        guardianId: input.guardianIds[0] ?? null,
        secondGuardianId: input.guardianIds[1] ?? null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'consent.paper_answer',
          targetId: id,
          details: {
            requestId,
            formId: form.id,
            responseId,
            answer: input.answer,
            signedOn: input.signedOn,
            signer: input.signer,
            guardianIds: input.guardianIds,
          },
        },
      };
    });
  }

  /** A slip recorded by mistake: cancelled with a reason, with the answer it made. */
  cancel(ctx: SchoolContext, requestId: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const missing = {
        code: 'paper_answer_not_found',
        message: 'Per questo studente non c’è un tagliando registrato.',
      };
      const [response] = await tx
        .select({ id: consentResponses.id })
        .from(consentResponses)
        .where(
          and(
            eq(consentResponses.requestId, requestId),
            eq(consentResponses.respondentRole, 'paper'),
            isNull(consentResponses.cancelledAt),
          ),
        );
      if (!response) throw notFound(missing.code, missing.message);
      const paperId = await cancelStandingPaperRecord(
        tx,
        ctx,
        PAPER_ANSWERS,
        response.id,
        input.reason,
        missing,
      );
      await tx
        .update(consentResponses)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(consentResponses.id, response.id));
      return {
        result: { id: paperId },
        record: {
          action: 'consent.paper_answer_cancel',
          targetId: paperId,
          details: { requestId, responseId: response.id, reason: input.reason },
        },
      };
    });
  }

  private async request(tx: TenantTransaction, requestId: string) {
    const [row] = await tx
      .select({ form: consentForms, student: students })
      .from(consentRequests)
      .innerJoin(consentForms, eq(consentForms.id, consentRequests.formId))
      .innerJoin(students, eq(students.id, consentRequests.studentId))
      .where(eq(consentRequests.id, requestId));
    if (!row) throw notFound('consent_request_not_found', 'Richiesta inesistente.');
    return row;
  }
}
