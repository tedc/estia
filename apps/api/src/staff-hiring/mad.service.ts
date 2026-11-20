import { Inject, Injectable } from '@nestjs/common';
import type {
  AnswerMadConvocation,
  ConvokedMad,
  ConvokeMad,
  CreatedResponse,
  MadApplication,
  MadConvocation,
  MadListQuery,
} from '@registro/contracts';
import {
  madApplications,
  madConvocations,
  madMails,
  protocolEntries,
  type TenantTransaction,
} from '@registro/db';
import {
  checkMadAnswer,
  type MadAnswer,
  madConvocationState,
  madResponseDeadline,
  madState,
  newId,
  normalizeMadPost,
  orderMad,
  protocolSignature,
} from '@registro/domain';
import { and, arrayContains, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { hasCapability, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { STORAGE } from '../common/tokens';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { madPolicyOf } from '../school-settings/criteria';
import type { FileStorage } from '../storage/storage';

type Application = typeof madApplications.$inferSelect;
type Convocation = typeof madConvocations.$inferSelect;

const ANSWER_PROBLEMS = {
  already_answered: 'La risposta è già registrata.',
  convocation_withdrawn: 'La convocazione è ritirata.',
} as const;

/**
 * The messe a disposizione as the office of the personnel reads them (PERS-10): valid offers of
 * a classe di concorso or profile, in the school's order, when the graduatoria is exhausted; the
 * curriculum (each download audited); convocations by e-mail with the school's deadline, the
 * answer recorded once; an offer annulled with a reason. `staff.admin` only.
 */
@Injectable()
export class MadService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(STORAGE) private readonly storage: FileStorage,
  ) {}

  list(ctx: SchoolContext, query: MadListQuery): Promise<MadApplication[]> {
    requireOffice(ctx);
    const post = query.post === undefined ? undefined : normalizeMadPost(query.post);
    if (post === null)
      throw badRequest('post_invalid', 'Scrivi la classe di concorso così: A-12, ADSS, CS.');
    return this.actions.read(ctx, async (tx) => {
      const policy = await madPolicyOf(tx);
      const today = todayInItaly();
      const rows = await tx
        .select({ a: madApplications, p: protocolEntries })
        .from(madApplications)
        .leftJoin(protocolEntries, eq(protocolEntries.id, madApplications.protocolEntryId))
        .where(
          and(
            post ? arrayContains(madApplications.posts, [post]) : undefined,
            query.state === 'active'
              ? and(
                  isNotNull(madApplications.confirmedAt),
                  isNull(madApplications.supersededAt),
                  isNull(madApplications.erasedAt),
                  isNull(madApplications.cancelledAt),
                  sql`${madApplications.retainUntil} >= ${today}`,
                )
              : undefined,
          ),
        )
        .orderBy(desc(madApplications.createdAt))
        .limit(1000);
      const convocations = rows.length
        ? await tx
            .select()
            .from(madConvocations)
            .where(
              inArray(
                madConvocations.applicationId,
                rows.map((r) => r.a.id),
              ),
            )
            .orderBy(desc(madConvocations.createdAt))
        : [];
      const mails = await mailStatusOf(
        tx,
        convocations.map((c) => c.id),
      );
      const doubled = await doubledTaxCodes(tx, today);
      const now = new Date();
      const byId = new Map(rows.map((r) => [r.a.id, r]));
      return orderMad(
        rows.map((r) => r.a),
        policy.order,
      ).map((a) => {
        const p = byId.get(a.id)?.p ?? null;
        return applicationOf(
          a,
          p ? protocolSignature(p.number, p.year) : null,
          convocations
            .filter((c) => c.applicationId === a.id)
            .map((c) => convocationOf(c, mails.get(c.id) ?? 'pending', now)),
          now,
          today,
          doubled,
        );
      });
    });
  }

  /**
   * The bytes of the curriculum; every download leaves an audit line. Before the e-mail is
   * confirmed the file is in quarantine (SEC-12): anyone could have sent it, and it is erased
   * with the offer if nobody confirms.
   */
  async curriculum(ctx: SchoolContext, id: string) {
    requireOffice(ctx);
    const a = await this.actions.write(ctx, async (tx) => {
      const [found] = await tx.select().from(madApplications).where(eq(madApplications.id, id));
      if (!found?.cvStorageKey || found.erasedAt)
        throw notFound('curriculum_not_found', 'Curriculum non allegato o già cancellato.');
      if (!found.confirmedAt)
        throw unprocessable(
          'mad_curriculum_quarantined',
          'Il curriculum si apre dopo la conferma dell’email: fino ad allora resta in quarantena.',
        );
      return { result: found, record: { action: 'mad.curriculum_download', targetId: id } };
    });
    return {
      filename: a.cvFilename ?? 'curriculum',
      contentType: a.cvContentType ?? 'application/octet-stream',
      body: await this.storage.get(a.cvStorageKey as string),
    };
  }

  /** An offer annulled by the office (spam, a mistake): it stays, with the reason. */
  cancel(ctx: SchoolContext, id: string, reason: string): Promise<CreatedResponse> {
    requireOffice(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [a] = await tx.select().from(madApplications).where(eq(madApplications.id, id));
      if (!a) throw notFound('mad_not_found', 'Messa a disposizione inesistente.');
      if (a.cancelledAt) throw unprocessable('already_cancelled', 'È già annullata.');
      // An erased offer changes no more (trigger `registro_guard_mad_application`).
      if (a.erasedAt)
        throw unprocessable(
          'mad_erased',
          'I dati di questa messa a disposizione sono già cancellati.',
        );
      await tx
        .update(madApplications)
        .set(cancellationBy(ctx, reason))
        .where(eq(madApplications.id, id));
      return {
        result: { id },
        record: { action: 'mad.cancel', targetId: id, details: { reason } },
      };
    });
  }

  /** Convokes valid offers of the post; the worker e-mails each one the post and the deadline. */
  convoke(ctx: SchoolContext, input: ConvokeMad): Promise<ConvokedMad> {
    requireOffice(ctx);
    const post = normalizeMadPost(input.post);
    if (!post)
      throw badRequest('post_invalid', 'Scrivi la classe di concorso così: A-12, ADSS, CS.');
    const ids = [...new Set(input.applicationIds)];
    return this.actions.write(ctx, async (tx) => {
      const policy = await madPolicyOf(tx);
      const today = todayInItaly();
      const now = new Date();
      const rows = await tx.select().from(madApplications).where(inArray(madApplications.id, ids));
      if (rows.length !== ids.length)
        throw notFound('mad_not_found', 'Una messa a disposizione non esiste.');
      for (const a of rows) {
        if (madState(a, now, today) !== 'active')
          throw unprocessable(
            'mad_not_active',
            `La messa a disposizione di ${a.givenName} ${a.familyName} non è più valida.`,
          );
        if (!a.posts.includes(post))
          throw unprocessable(
            'post_not_offered',
            `${a.givenName} ${a.familyName} non ha dato disponibilità per ${post}.`,
          );
      }
      const respondBy = madResponseDeadline(now, policy.responseHours);
      const created: string[] = [];
      for (const a of rows) {
        const id = newId('madConvocation');
        await tx.insert(madConvocations).values({
          id,
          schoolId: ctx.schoolId,
          applicationId: a.id,
          post,
          employmentKind: input.employmentKind ?? 'short_term',
          weeklyMinutes: input.weeklyMinutes,
          startsOn: input.startsOn,
          endsOn: input.endsOn,
          respondBy,
          convokedBy: ctx.userId,
        });
        await tx.insert(madMails).values({
          id: newId('madMail'),
          schoolId: ctx.schoolId,
          applicationId: a.id,
          convocationId: id,
          kind: 'convocation',
        });
        created.push(id);
      }
      return {
        result: { ids: created, respondBy: respondBy.toISOString() },
        record: {
          action: 'mad.convoke',
          targetId: null,
          details: {
            convocations: created,
            post,
            weeklyMinutes: input.weeklyMinutes,
            startsOn: input.startsOn,
            endsOn: input.endsOn,
          },
        },
      };
    });
  }

  /** The answer as it arrived (e-mail, PEC, phone): once. */
  answer(ctx: SchoolContext, id: string, input: AnswerMadConvocation): Promise<CreatedResponse> {
    requireOffice(ctx);
    return this.actions.write(ctx, async (tx) => {
      const c = await convocation(tx, id);
      const check = checkMadAnswer({ ...c, answer: c.answer as MadAnswer | null });
      if (!check.ok) throw unprocessable(check.reason, ANSWER_PROBLEMS[check.reason]);
      await tx
        .update(madConvocations)
        .set({
          answer: input.answer,
          answeredAt: new Date(),
          answeredBy: ctx.userId,
          answerNote: input.note ?? null,
        })
        .where(eq(madConvocations.id, id));
      return {
        result: { id },
        record: { action: 'mad.answer', targetId: id, details: { answer: input.answer } },
      };
    });
  }

  withdraw(ctx: SchoolContext, id: string, reason: string): Promise<CreatedResponse> {
    requireOffice(ctx);
    return this.actions.write(ctx, async (tx) => {
      const c = await convocation(tx, id);
      if (c.answer) throw unprocessable('already_answered', ANSWER_PROBLEMS.already_answered);
      if (c.cancelledAt) throw unprocessable('already_cancelled', 'È già ritirata.');
      await tx
        .update(madConvocations)
        .set(cancellationBy(ctx, reason))
        .where(eq(madConvocations.id, id));
      return {
        result: { id },
        record: { action: 'mad.withdraw', targetId: id, details: { reason } },
      };
    });
  }
}

function requireOffice(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'staff.admin'))
    throw forbidden(
      'role_required',
      'Le messe a disposizione le legge la segreteria del personale.',
    );
}

async function convocation(tx: TenantTransaction, id: string): Promise<Convocation> {
  const [c] = await tx
    .select()
    .from(madConvocations)
    .where(eq(madConvocations.id, id))
    .for('update');
  if (!c) throw notFound('convocation_not_found', 'Convocazione inesistente.');
  return c;
}

async function mailStatusOf(
  tx: TenantTransaction,
  convocationIds: string[],
): Promise<Map<string, MadConvocation['mail']>> {
  if (convocationIds.length === 0) return new Map();
  const rows = await tx
    .select({ id: madMails.convocationId, status: madMails.status })
    .from(madMails)
    .where(inArray(madMails.convocationId, convocationIds));
  return new Map(rows.map((r) => [r.id as string, r.status as MadConvocation['mail']]));
}

function convocationOf(c: Convocation, mail: MadConvocation['mail'], now: Date): MadConvocation {
  return {
    id: c.id,
    applicationId: c.applicationId,
    post: c.post,
    employmentKind: c.employmentKind,
    weeklyMinutes: c.weeklyMinutes,
    startsOn: c.startsOn,
    endsOn: c.endsOn,
    convokedAt: c.createdAt.toISOString(),
    respondBy: c.respondBy.toISOString(),
    mail,
    state: madConvocationState({ ...c, answer: c.answer as MadAnswer | null }, now),
    answerNote: c.answerNote,
  };
}

/**
 * The codici fiscali of more than one valid offer (SEC-12): an offer replaces the earlier one
 * only from the same e-mail, so two addresses with one codice fiscale both stay, flagged.
 */
async function doubledTaxCodes(tx: TenantTransaction, today: string): Promise<Set<string>> {
  const rows = await tx
    .select({ taxCode: madApplications.taxCode })
    .from(madApplications)
    .where(
      and(
        isNotNull(madApplications.confirmedAt),
        isNull(madApplications.supersededAt),
        isNull(madApplications.erasedAt),
        isNull(madApplications.cancelledAt),
        sql`${madApplications.retainUntil} >= ${today}`,
      ),
    )
    .groupBy(madApplications.taxCode)
    .having(sql`count(*) > 1`);
  return new Set(rows.map((r) => r.taxCode));
}

function applicationOf(
  a: Application,
  signature: string | null,
  convocations: MadConvocation[],
  now: Date,
  today: string,
  doubled: ReadonlySet<string> = new Set(),
): MadApplication {
  const state = madState(a, now, today);
  return {
    id: a.id,
    state,
    familyName: a.familyName,
    givenName: a.givenName,
    taxCode: a.taxCode,
    birthDate: a.birthDate,
    email: a.email,
    phone: a.phone,
    posts: a.posts,
    qualifications: a.qualifications,
    experience: a.experience,
    submittedAt: a.createdAt.toISOString(),
    confirmedAt: a.confirmedAt?.toISOString() ?? null,
    protocolSignature: signature,
    retainUntil: a.retainUntil,
    curriculum:
      a.cvStorageKey && a.cvSha256
        ? {
            filename: a.cvFilename ?? 'curriculum',
            contentType: a.cvContentType ?? 'application/octet-stream',
            sizeBytes: a.cvSizeBytes ?? 0,
            sha256: a.cvSha256,
          }
        : null,
    cancellationReason: a.cancellationReason,
    convocations,
    duplicateTaxCode: state === 'active' && doubled.has(a.taxCode),
  };
}
