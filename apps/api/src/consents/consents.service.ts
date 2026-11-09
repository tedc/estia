import { Injectable } from '@nestjs/common';
import type {
  AnswerConsent,
  CancelRequest,
  ConsentForm,
  ConsentFormSummary,
  ConsentStatus,
  CreateConsentForm,
  CreatedResponse,
  MyConsentRequest,
  PublishedConsentForm,
  StudentConsentRequest,
} from '@registro/contracts';
import {
  classGroups,
  communicationRecipients,
  communications,
  consentForms,
  consentGuardianAnswers,
  consentPaperAnswers,
  consentRequests,
  consentResponses,
  enrollments,
  guardianships,
  students,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  answersInRegister,
  type ConsentFormKind,
  checkConsentAnswer,
  consentRespondent,
  isAdult,
  jointConsentAnswer,
  newId,
  tallyConsents,
} from '@registro/domain';
import { and, asc, desc, eq, gte, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  classOfStudent,
  hasAnyRole,
  isAdmin,
  requireAnyRole,
  STAFF_ROLES,
  teachesClass,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { guardedStudents, guardianMayAct } from '../common/guardians';
import { notify } from '../common/notify';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { consentAnswerChannelOf } from '../school-settings/criteria';
import { paperAnswersOf } from './consent-paper';

const REFUSALS = {
  form_withdrawn: 'Il modulo è stato ritirato.',
  deadline_passed: 'La scadenza è passata.',
  already_answered: 'C’è già una risposta: per cambiarla si revoca prima quella data.',
  not_a_respondent:
    'Risponde un genitore o tutore; per uno studente maggiorenne risponde lo studente.',
  register_not_used:
    'La scuola raccoglie questo modulo sul tagliando di carta: firmalo e consegnalo a scuola.',
} as const;

type RespondentRole = 'guardian' | 'self' | 'paper';
const roleOf = (stored: string | undefined): RespondentRole | null =>
  stored === 'guardian' || stored === 'self' || stored === 'paper' ? stored : null;

export interface FormDraft {
  kind: ConsentFormKind;
  title: string;
  body: string;
  deadline: string | null;
  studentIds: readonly string[];
  previousFormId?: string | null;
  notify: boolean;
  /** Every guardian must answer (CON-1). */
  allGuardians?: boolean;
}

/**
 * Publishes a form inside the caller's transaction: one request per student (with their class
 * today) and, when asked, a communication to who has to answer. Used by other modules too (field
 * trips ask their authorisations through it).
 */
export async function publishConsentForm(
  tx: TenantTransaction,
  ctx: SchoolContext,
  draft: FormDraft,
): Promise<PublishedConsentForm> {
  const id = newId('consentForm');
  const today = todayInItaly();
  const studentIds = [...new Set(draft.studentIds)];
  if (studentIds.length === 0)
    throw unprocessable('no_students', 'Nessuno studente a cui chiedere il modulo.');
  let version = 1;
  if (draft.previousFormId) {
    const [previous] = await tx
      .select()
      .from(consentForms)
      .where(eq(consentForms.id, draft.previousFormId));
    if (!previous) throw notFound('consent_form_not_found', 'Modulo precedente inesistente.');
    // A new version withdraws the old one: only who could withdraw it may replace it.
    if (!isAdmin(ctx) && previous.createdBy !== ctx.userId)
      throw forbidden(
        'not_your_form',
        'Sostituisce il modulo chi l’ha pubblicato o la segreteria.',
      );
    version = previous.version + 1;
    if (!previous.cancelledAt)
      await tx
        .update(consentForms)
        .set(cancellationBy(ctx, `Sostituito dalla versione ${version}`))
        .where(eq(consentForms.id, previous.id));
  }
  await tx.insert(consentForms).values({
    id,
    schoolId: ctx.schoolId,
    kind: draft.kind,
    title: draft.title,
    body: draft.body,
    version,
    previousFormId: draft.previousFormId ?? null,
    deadline: draft.deadline,
    allGuardians: draft.allGuardians ?? false,
    createdBy: ctx.userId,
  });
  const classes = new Map<string, string | null>();
  for (const studentId of studentIds)
    classes.set(studentId, await classOfStudent(tx, studentId, today));
  await tx.insert(consentRequests).values(
    studentIds.map((studentId) => ({
      id: newId('consentRequest'),
      schoolId: ctx.schoolId,
      formId: id,
      studentId,
      classGroupId: classes.get(studentId) ?? null,
    })),
  );
  let communicationId: string | null = null;
  if (draft.notify) {
    const recipients = await respondentsOf(tx, studentIds, today);
    if (recipients.length > 0) {
      communicationId = newId('communication');
      await tx.insert(communications).values({
        id: communicationId,
        schoolId: ctx.schoolId,
        authorId: ctx.userId,
        scope: 'people',
        audience: { userIds: recipients, consentFormId: id },
        title: draft.title,
        body: draft.body,
        consentFormId: id,
      });
      await tx.insert(communicationRecipients).values(
        recipients.map((userId) => ({
          schoolId: ctx.schoolId,
          communicationId: communicationId as string,
          userId,
        })),
      );
    }
  }
  await notify(tx, ctx.userId, ctx.schoolId, {
    kind: 'consent_request',
    targetId: id,
    userIds: await respondentsOf(tx, studentIds, today),
  });
  return { id, requestCount: studentIds.length, communicationId };
}

/** Who has to answer for these students: guardians of the minors, the students of age. */
async function respondentsOf(tx: TenantTransaction, studentIds: string[], on: string) {
  const rows = await tx
    .select({ id: students.id, userId: students.userId, birthDate: students.birthDate })
    .from(students)
    .where(inArray(students.id, studentIds));
  const users = new Set<string>();
  const minors = rows.filter((r) => !isAdult(r.birthDate, on)).map((r) => r.id);
  for (const r of rows) if (isAdult(r.birthDate, on) && r.userId) users.add(r.userId);
  if (minors.length) {
    const links = await tx
      .select({ userId: guardianships.userId, studentId: guardianships.studentId })
      .from(guardianships)
      .where(and(inArray(guardianships.studentId, minors), eq(guardianships.accessDenied, false)));
    for (const l of links) users.add(l.userId);
  }
  return [...users];
}

/**
 * Forms and consents: published by the administration or by the teachers of the classes
 * concerned; answered by a guardian of a minor or by the student of age; the status by class.
 */
@Injectable()
export class ConsentsService {
  constructor(private readonly actions: SchoolActions) {}

  publish(ctx: SchoolContext, input: CreateConsentForm): Promise<PublishedConsentForm> {
    return this.actions.write(ctx, async (tx) => {
      const today = todayInItaly();
      const studentIds = new Set(input.audience.studentIds);
      for (const classGroupId of input.audience.classGroupIds) {
        await this.requirePublisher(tx, ctx, classGroupId, today);
        const rows = await tx
          .select({ studentId: enrollments.studentId })
          .from(enrollments)
          .where(
            and(
              eq(enrollments.classGroupId, classGroupId),
              lte(enrollments.startsOn, today),
              or(isNull(enrollments.endsOn), gte(enrollments.endsOn, today)),
            ),
          );
        for (const r of rows) studentIds.add(r.studentId);
      }
      for (const studentId of input.audience.studentIds) {
        const classGroupId = await classOfStudent(tx, studentId, today);
        if (!classGroupId && !isAdmin(ctx))
          throw badRequest('student_not_enrolled', 'Uno studente non è iscritto a una classe.');
        if (classGroupId) await this.requirePublisher(tx, ctx, classGroupId, today);
      }
      const published = await publishConsentForm(tx, ctx, {
        kind: input.kind,
        title: input.title,
        body: input.body,
        deadline: input.deadline ?? null,
        studentIds: [...studentIds],
        previousFormId: input.previousFormId ?? null,
        notify: input.notify,
        allGuardians: input.allGuardians,
      });
      return {
        result: published,
        record: {
          action: 'consent_form.publish',
          targetId: published.id,
          details: {
            kind: input.kind,
            requestCount: published.requestCount,
            previousFormId: input.previousFormId ?? null,
          },
        },
      };
    });
  }

  withdraw(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const form = await this.form(tx, id);
      if (!isAdmin(ctx) && form.createdBy !== ctx.userId)
        throw forbidden('not_your_form', 'Ritira il modulo chi l’ha pubblicato o la segreteria.');
      await tx
        .update(consentForms)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(consentForms.id, id));
      return {
        result: { id },
        record: { action: 'consent_form.withdraw', targetId: id, details: input },
      };
    });
  }

  status(ctx: SchoolContext, id: string): Promise<ConsentStatus> {
    return this.actions.read(ctx, async (tx) => {
      const form = await this.form(tx, id);
      const rows = await tx
        .select({ request: consentRequests, student: students, response: consentResponses })
        .from(consentRequests)
        .innerJoin(students, eq(students.id, consentRequests.studentId))
        .leftJoin(
          consentResponses,
          and(
            eq(consentResponses.requestId, consentRequests.id),
            isNull(consentResponses.cancelledAt),
          ),
        )
        .where(eq(consentRequests.formId, id))
        .orderBy(asc(students.familyName), asc(students.givenName));
      const allClassIds = [
        ...new Set(rows.map((r) => r.request.classGroupId).filter((c) => c !== null)),
      ] as string[];
      // A teacher of some of the classes sees those classes only, not the whole audience.
      let visible = rows;
      if (!isAdmin(ctx) && form.createdBy !== ctx.userId) {
        const taught = new Set<string>();
        if (hasAnyRole(ctx, ['teacher', 'class_coordinator']))
          for (const classGroupId of allClassIds)
            if (await teachesClass(tx, ctx.userId, classGroupId, todayInItaly()))
              taught.add(classGroupId);
        if (taught.size === 0)
          throw forbidden(
            'not_your_form',
            'Lo stato lo vedono la segreteria e i docenti delle classi.',
          );
        visible = rows.filter((r) => r.request.classGroupId && taught.has(r.request.classGroupId));
      }
      const classIds = [...new Set(visible.map((r) => r.request.classGroupId as string))].filter(
        Boolean,
      );
      const classRows = classIds.length
        ? await tx
            .select()
            .from(classGroups)
            .where(inArray(classGroups.id, classIds as string[]))
        : [];
      const paperOf = await paperAnswersOf(
        tx,
        visible.flatMap((r) => (r.response ? [r.response.id] : [])),
      );
      const tally = tallyConsents(
        visible.map((r) => ({
          group: r.request.classGroupId ?? '',
          answer: r.response?.answer ?? null,
        })),
      );
      return {
        form: formOf(form),
        byClass: [...tally.entries()].map(([group, t]) => {
          const cls = classRows.find((c) => c.id === group);
          return {
            classGroupId: group || null,
            className: cls ? `${cls.level}ª ${cls.section}` : null,
            ...t,
          };
        }),
        students: visible.map((r) => ({
          requestId: r.request.id,
          studentId: r.student.id,
          givenName: r.student.givenName,
          familyName: r.student.familyName,
          classGroupId: r.request.classGroupId,
          answer: r.response?.answer ?? null,
          respondentRole: roleOf(r.response?.respondentRole),
          respondedAt: r.response?.createdAt.toISOString() ?? null,
          paperAnswer: r.response ? paperOf(r.response.id) : null,
        })),
        answerChannel: await consentAnswerChannelOf(tx),
      };
    });
  }

  /** Every form of the school for the administration; a teacher sees the forms they wrote. */
  list(ctx: SchoolContext): Promise<ConsentFormSummary[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const forms = await tx
        .select()
        .from(consentForms)
        .where(isAdmin(ctx) ? undefined : eq(consentForms.createdBy, ctx.userId))
        .orderBy(desc(consentForms.createdAt));
      if (forms.length === 0) return [];
      const answers = await tx
        .select({ formId: consentRequests.formId, answer: consentResponses.answer })
        .from(consentRequests)
        .leftJoin(
          consentResponses,
          and(
            eq(consentResponses.requestId, consentRequests.id),
            isNull(consentResponses.cancelledAt),
          ),
        )
        .where(
          inArray(
            consentRequests.formId,
            forms.map((f) => f.id),
          ),
        );
      const tally = tallyConsents(answers.map((a) => ({ group: a.formId, answer: a.answer })));
      return forms.map((f) => ({
        ...formOf(f),
        ...(tally.get(f.id) ?? { total: 0, accepted: 0, refused: 0, pending: 0 }),
      }));
    });
  }

  /** The forms a student was asked, newest first, with the standing answer and its author. */
  ofStudent(ctx: SchoolContext, studentId: string): Promise<StudentConsentRequest[]> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const [student] = await tx
        .select({ id: students.id })
        .from(students)
        .where(eq(students.id, studentId));
      if (!student) throw notFound('student_not_found', 'Studente inesistente.');
      const rows = await tx
        .select({
          request: consentRequests,
          form: consentForms,
          response: consentResponses,
          respondedByName: users.displayName,
        })
        .from(consentRequests)
        .innerJoin(consentForms, eq(consentForms.id, consentRequests.formId))
        .leftJoin(
          consentResponses,
          and(
            eq(consentResponses.requestId, consentRequests.id),
            isNull(consentResponses.cancelledAt),
          ),
        )
        .leftJoin(users, eq(users.id, consentResponses.respondedBy))
        .where(eq(consentRequests.studentId, studentId))
        .orderBy(desc(consentForms.createdAt));
      const paperOf = await paperAnswersOf(
        tx,
        rows.flatMap((r) => (r.response ? [r.response.id] : [])),
      );
      return rows.map((r) => ({
        requestId: r.request.id,
        form: formOf(r.form),
        answer: r.response?.answer ?? null,
        responseId: r.response?.id ?? null,
        respondentRole: roleOf(r.response?.respondentRole),
        respondedByName: r.response ? r.respondedByName : null,
        respondedAt: r.response?.createdAt.toISOString() ?? null,
        paperAnswer: r.response ? paperOf(r.response.id) : null,
      }));
    });
  }

  /** The forms I have to answer: for my children (minors) and for myself (of age). */
  mine(ctx: SchoolContext): Promise<MyConsentRequest[]> {
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      const studentIds = await this.answerableStudents(tx, ctx, today);
      if (studentIds.size === 0) return [];
      const rows = await tx
        .select({
          request: consentRequests,
          form: consentForms,
          student: students,
          response: consentResponses,
        })
        .from(consentRequests)
        .innerJoin(consentForms, eq(consentForms.id, consentRequests.formId))
        .innerJoin(students, eq(students.id, consentRequests.studentId))
        .leftJoin(
          consentResponses,
          and(
            eq(consentResponses.requestId, consentRequests.id),
            isNull(consentResponses.cancelledAt),
          ),
        )
        .where(inArray(consentRequests.studentId, [...studentIds]))
        .orderBy(desc(consentForms.createdAt));
      const joint = rows.filter((r) => r.form.allGuardians).map((r) => r.request.id);
      const mineByRequest = new Map(
        (joint.length
          ? await tx
              .select({
                requestId: consentGuardianAnswers.requestId,
                answer: consentGuardianAnswers.answer,
              })
              .from(consentGuardianAnswers)
              .where(
                and(
                  inArray(consentGuardianAnswers.requestId, joint),
                  eq(consentGuardianAnswers.guardianId, ctx.userId),
                  isNull(consentGuardianAnswers.cancelledAt),
                ),
              )
          : []
        ).map((a) => [a.requestId, a.answer]),
      );
      const inRegister = answersInRegister(await consentAnswerChannelOf(tx));
      return rows.map((r) => ({
        requestId: r.request.id,
        form: formOf(r.form),
        studentId: r.student.id,
        studentName: `${r.student.givenName} ${r.student.familyName}`,
        answer: r.response?.answer ?? null,
        responseId: r.response?.id ?? null,
        respondedAt: r.response?.createdAt.toISOString() ?? null,
        canAnswer:
          inRegister &&
          checkConsentAnswer({
            on: today,
            deadline: r.form.deadline,
            formWithdrawn: r.form.cancelledAt !== null,
            alreadyAnswered: r.response !== null || mineByRequest.has(r.request.id),
            respondent: 'guardian',
          }).ok,
        ...(r.form.allGuardians ? { myAnswer: mineByRequest.get(r.request.id) ?? null } : {}),
        respondentRole: roleOf(r.response?.respondentRole),
        answerOnPaper: !inRegister,
      }));
    });
  }

  answer(ctx: SchoolContext, requestId: string, input: AnswerConsent): Promise<CreatedResponse> {
    const id = newId('consentResponse');
    return this.actions.write<CreatedResponse>(ctx, async (tx) => {
      const today = todayInItaly();
      const [row] = await tx
        .select({ request: consentRequests, form: consentForms })
        .from(consentRequests)
        .innerJoin(consentForms, eq(consentForms.id, consentRequests.formId))
        .where(eq(consentRequests.id, requestId));
      if (!row) throw notFound('consent_request_not_found', 'Richiesta inesistente.');
      const respondent = await this.respondent(tx, ctx, row.request.studentId, today);
      if (respondent === null)
        throw notFound('consent_request_not_found', 'Richiesta inesistente.');
      const standing = await tx
        .select({ id: consentResponses.id })
        .from(consentResponses)
        .where(
          and(eq(consentResponses.requestId, requestId), isNull(consentResponses.cancelledAt)),
        );
      const check = checkConsentAnswer({
        on: today,
        deadline: row.form.deadline,
        formWithdrawn: row.form.cancelledAt !== null,
        alreadyAnswered: standing.length > 0,
        respondent,
      });
      if (!check.ok) throw unprocessable(check.reason, REFUSALS[check.reason]);
      if (!answersInRegister(await consentAnswerChannelOf(tx)))
        throw unprocessable('register_not_used', REFUSALS.register_not_used);
      if (row.form.allGuardians && respondent === 'guardian')
        return this.answerJointly(tx, ctx, row.request, row.form.id, input.answer, today);
      await tx.insert(consentResponses).values({
        id,
        schoolId: ctx.schoolId,
        requestId,
        answer: input.answer,
        respondedBy: ctx.userId,
        respondentRole: respondent,
      });
      return {
        result: { id },
        record: {
          action: 'consent.answer',
          targetId: id,
          details: { requestId, formId: row.form.id, answer: input.answer, respondent },
        },
      };
    });
  }

  /** Withdrawing a consent (or a refusal): any respondent for the student, before the deadline. */
  revoke(ctx: SchoolContext, responseId: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select({ response: consentResponses, request: consentRequests })
        .from(consentResponses)
        .innerJoin(consentRequests, eq(consentRequests.id, consentResponses.requestId))
        .where(eq(consentResponses.id, responseId));
      if (!row) throw notFound('consent_response_not_found', 'Risposta inesistente.');
      if ((await this.respondent(tx, ctx, row.request.studentId, todayInItaly())) === null)
        throw notFound('consent_response_not_found', 'Risposta inesistente.');
      await tx
        .update(consentResponses)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(consentResponses.id, responseId));
      // An answer given on paper withdrawn in the register: its slip no longer stands (HYB-2).
      await tx
        .update(consentPaperAnswers)
        .set(cancellationBy(ctx, input.reason))
        .where(
          and(
            eq(consentPaperAnswers.responseId, responseId),
            isNull(consentPaperAnswers.cancelledAt),
          ),
        );
      // A joint answer withdrawn: every guardian answers again (CON-1).
      await tx
        .update(consentGuardianAnswers)
        .set(cancellationBy(ctx, input.reason))
        .where(
          and(
            eq(consentGuardianAnswers.requestId, row.request.id),
            isNull(consentGuardianAnswers.cancelledAt),
          ),
        );
      return {
        result: { id: responseId },
        record: { action: 'consent.revoke', targetId: responseId, details: input },
      };
    });
  }

  /**
   * One guardian's answer to a form for every guardian (CON-1): recorded on its own; the
   * request's answer follows once all who may act accepted, or as soon as one refused.
   */
  private async answerJointly(
    tx: TenantTransaction,
    ctx: SchoolContext,
    request: typeof consentRequests.$inferSelect,
    formId: string,
    answer: 'accepted' | 'refused',
    on: string,
  ) {
    // Two guardians answering at once must not both miss the other's answer.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`consent:${request.id}`}))`);
    const standing = await tx
      .select()
      .from(consentGuardianAnswers)
      .where(
        and(
          eq(consentGuardianAnswers.requestId, request.id),
          isNull(consentGuardianAnswers.cancelledAt),
        ),
      );
    if (standing.some((a) => a.guardianId === ctx.userId))
      throw unprocessable('already_answered', REFUSALS.already_answered);
    const id = newId('consentGuardianAnswer');
    await tx.insert(consentGuardianAnswers).values({
      id,
      schoolId: ctx.schoolId,
      requestId: request.id,
      guardianId: ctx.userId,
      answer,
    });
    const links = await tx
      .select({ userId: guardianships.userId })
      .from(guardianships)
      .where(
        and(eq(guardianships.studentId, request.studentId), eq(guardianships.accessDenied, false)),
      );
    let guardians = 0;
    for (const l of new Set(links.map((x) => x.userId)))
      if (await guardianMayAct(tx, l, request.studentId, 'record', on)) guardians++;
    const outcome = jointConsentAnswer([...standing.map((a) => a.answer), answer], guardians);
    let responseId: string | null = null;
    if (outcome !== 'pending') {
      responseId = newId('consentResponse');
      await tx.insert(consentResponses).values({
        id: responseId,
        schoolId: ctx.schoolId,
        requestId: request.id,
        answer: outcome,
        respondedBy: ctx.userId,
        respondentRole: 'guardian',
      });
    }
    return {
      result: { id },
      record: {
        action: 'consent.answer_guardian',
        targetId: id,
        details: { requestId: request.id, formId, answer, outcome, responseId },
      },
    };
  }

  private async respondent(
    tx: TenantTransaction,
    ctx: SchoolContext,
    studentId: string,
    on: string,
  ) {
    const [student] = await tx.select().from(students).where(eq(students.id, studentId));
    if (!student) return null;
    return consentRespondent({
      studentIsAdult: isAdult(student.birthDate, on),
      isSelf: hasAnyRole(ctx, ['student']) && student.userId === ctx.userId,
      isEligibleGuardian:
        hasAnyRole(ctx, ['guardian']) &&
        (await guardedStudents(tx, ctx.userId, [studentId], 'record', on)).has(studentId),
    });
  }

  private async answerableStudents(tx: TenantTransaction, ctx: SchoolContext, on: string) {
    const ids = new Set<string>();
    if (hasAnyRole(ctx, ['guardian']))
      for (const id of await guardedStudents(tx, ctx.userId, null, 'record', on)) {
        const [s] = await tx.select().from(students).where(eq(students.id, id));
        if (s && !isAdult(s.birthDate, on)) ids.add(id);
      }
    if (hasAnyRole(ctx, ['student'])) {
      const own = await tx.select().from(students).where(eq(students.userId, ctx.userId));
      for (const s of own) if (isAdult(s.birthDate, on)) ids.add(s.id);
    }
    return ids;
  }

  private async requirePublisher(
    tx: TenantTransaction,
    ctx: SchoolContext,
    classGroupId: string,
    on: string,
  ) {
    if (isAdmin(ctx)) return;
    if (
      hasAnyRole(ctx, ['teacher', 'class_coordinator']) &&
      (await teachesClass(tx, ctx.userId, classGroupId, on))
    )
      return;
    throw forbidden('not_your_class', 'Un modulo per una classe lo pubblicano i suoi docenti.');
  }

  private async form(tx: TenantTransaction, id: string) {
    const [form] = await tx.select().from(consentForms).where(eq(consentForms.id, id));
    if (!form) throw notFound('consent_form_not_found', 'Modulo inesistente.');
    return form;
  }
}

function formOf(row: typeof consentForms.$inferSelect): ConsentForm {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    version: row.version,
    previousFormId: row.previousFormId,
    deadline: row.deadline,
    allGuardians: row.allGuardians,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    cancellation: cancellationOf(row),
  };
}
