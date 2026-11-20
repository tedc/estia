import { Injectable } from '@nestjs/common';
import {
  type AdhesionReceipt,
  type Adhesions,
  type AnswerAdhesion,
  type Audience,
  AudienceSchema,
  type CircularDraft,
  type Communication,
  type CreatedResponse,
  type DraftCircular,
  type PublishCircular,
  type PublishedCircular,
  type Reminded,
  type StrikeNoticeRequest,
  type StrikeNotices,
} from '@registro/contracts';
import {
  classGroups,
  communicationAdhesions,
  communicationRecipients,
  communications,
  schoolYears,
  type TenantTransaction,
  teachings,
  timetableEntries,
  users,
} from '@registro/db';
import {
  adhesionDueOn,
  adhesionSummary,
  adhesionsByChannel,
  CIRCULAR_CLASS_CODE,
  checkAdhesionAnswer,
  checkDeadlines,
  checkRegisterAdhesion,
  entriesOn,
  isPastDue,
  latestAnswers,
  newId,
  readProgress,
  strikeNoticeText,
  toRemind,
  unguaranteedHours,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNotNull, isNull, lte, max, sql } from 'drizzle-orm';
import {
  hasCapability,
  isAdmin,
  PRESIDENZA_ROLES,
  requireAnyRole,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { notify } from '../common/notify';
import { registerProtocolEntry } from '../protocol/register';
import { titolarioClass } from '../protocol/titolario';
import { cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { circularPaperPolicyOf } from '../school-settings/criteria';
import { resolveAudience } from './audience';
import { standingPaperReads } from './circular-paper';
import { toCommunication } from './communications.service';

/** The author's name as it was when the act was written (SEC-6); older rows: today's name. */
const AUTHOR_NAME = sql<string>`coalesce(${communications.authorName}, ${users.displayName})`;

const DEADLINE_REFUSAL = 'Una scadenza non può essere già passata.';
const ANSWER_REFUSALS = {
  no_adhesion_requested: 'Questa circolare non chiede un’adesione.',
  choice_not_allowed: 'Questa risposta non è prevista per questa adesione.',
  adhesion_closed: 'Il termine per rispondere è scaduto.',
} as const;

/**
 * Circulars (circolari): the office drafts, the principal signs and publishes. Publishing gives
 * the next number of the school year — gapless, because it is taken in the same transaction that
 * publishes, under a lock per school year — and resolves the recipients. Recipients acknowledge
 * by a date and, when asked, declare their adhesion (a strike: aderisco / non aderisco / non ho
 * ancora deciso).
 */
@Injectable()
export class CircularsService {
  constructor(private readonly actions: SchoolActions) {}

  draft(ctx: SchoolContext, input: DraftCircular): Promise<CreatedResponse> {
    requireDrafter(ctx);
    const id = newId('communication');
    const today = todayInItaly();
    return this.actions.write(ctx, async (tx) => {
      const deadlines = checkDeadlines(
        today,
        input.ackDueOn ?? null,
        input.adhesion?.dueOn ?? null,
      );
      if (!deadlines.ok) throw badRequest(deadlines.reason, DEADLINE_REFUSAL);
      // Checked now so the office hears of an empty audience before the principal does.
      if ((await resolveAudience(tx, input.audience, today)).length === 0)
        throw unprocessable('no_recipients', 'Nessuna persona corrisponde ai destinatari scelti.');
      const { scope, ...selection } = input.audience;
      await tx.insert(communications).values({
        id,
        schoolId: ctx.schoolId,
        authorId: ctx.userId,
        status: 'draft',
        scope,
        classGroupId: input.audience.scope === 'class' ? input.audience.classGroupId : null,
        campusId: input.audience.scope === 'campus' ? input.audience.campusId : null,
        audience: selection,
        title: input.title,
        body: input.body,
        ackDueOn: input.ackDueOn ?? null,
        adhesionKind: input.adhesion?.kind ?? null,
        adhesionDueOn: input.adhesion?.dueOn ?? null,
      });
      return {
        result: { id },
        record: {
          action: 'circular.draft',
          targetId: id,
          details: { scope, adhesionKind: input.adhesion?.kind ?? null },
        },
      };
    });
  }

  /** Drafts waiting for a signature, oldest first. */
  drafts(ctx: SchoolContext): Promise<CircularDraft[]> {
    requireCircularsStaff(ctx);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({ c: communications, author: AUTHOR_NAME })
        .from(communications)
        .innerJoin(users, eq(users.id, communications.authorId))
        .where(and(eq(communications.status, 'draft'), isNull(communications.cancelledAt)))
        .orderBy(asc(communications.createdAt));
      return rows.map(({ c, author }) => ({
        id: c.id,
        title: c.title,
        body: c.body,
        authorId: c.authorId,
        authorName: author,
        audience: audienceOf(c),
        ackDueOn: c.ackDueOn,
        adhesion: c.adhesionKind ? { kind: c.adhesionKind, dueOn: c.adhesionDueOn } : null,
        createdAt: c.createdAt.toISOString(),
        cancellation: cancellationOf(c),
      }));
    });
  }

  /** Signature and publication: the number, the recipients, the notifications. */
  publish(ctx: SchoolContext, id: string, input: PublishCircular): Promise<PublishedCircular> {
    if (!hasCapability(ctx, 'circulars.sign'))
      throw forbidden('signer_required', 'Le circolari le firma e pubblica il dirigente.');
    const today = todayInItaly();
    return this.actions.write(ctx, async (tx) => {
      const [year] = await tx
        .select({ id: schoolYears.id })
        .from(schoolYears)
        .where(and(lte(schoolYears.startsOn, today), gte(schoolYears.endsOn, today)));
      if (!year)
        throw unprocessable('no_school_year', 'Nessun anno scolastico comprende la data di oggi.');
      // One publication at a time per school year: the next number is read and taken under the
      // lock, and committed with the publication, so numbers have no holes and no duplicates.
      // Taken before reading the draft, so a second signature of the same draft sees it published.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`circulars:${year.id}`}))`);

      const [row] = await tx.select().from(communications).where(eq(communications.id, id));
      if (!row) throw notFound('communication_not_found', 'Comunicazione inesistente.');
      if (row.status !== 'draft')
        throw unprocessable('already_published', 'La circolare è già stata pubblicata.');
      if (row.cancelledAt) throw unprocessable('draft_discarded', 'La bozza è stata scartata.');
      if (input.adhesionDueOn && !row.adhesionKind)
        throw badRequest('no_adhesion_requested', ANSWER_REFUSALS.no_adhesion_requested);

      const ackDueOn = input.ackDueOn ?? row.ackDueOn;
      const answersDueOn = row.adhesionKind
        ? adhesionDueOn(row.adhesionKind, today, input.adhesionDueOn ?? row.adhesionDueOn)
        : null;
      const deadlines = checkDeadlines(today, ackDueOn, answersDueOn);
      if (!deadlines.ok) throw badRequest(deadlines.reason, DEADLINE_REFUSAL);

      const recipientIds = await resolveAudience(tx, audienceOf(row), today);
      if (recipientIds.length === 0)
        throw unprocessable('no_recipients', 'Nessuna persona corrisponde ai destinatari scelti.');

      const [last] = await tx
        .select({ number: max(communications.number) })
        .from(communications)
        .where(and(eq(communications.schoolYearId, year.id), isNotNull(communications.number)));
      const number = (last?.number ?? 0) + 1;
      await tx
        .update(communications)
        .set({
          status: 'published',
          schoolYearId: year.id,
          number,
          publishedAt: new Date(),
          publishedBy: ctx.userId,
          ackDueOn,
          adhesionDueOn: answersDueOn,
        })
        .where(eq(communications.id, id));
      await tx
        .insert(communicationRecipients)
        .values(
          recipientIds.map((userId) => ({ schoolId: ctx.schoolId, communicationId: id, userId })),
        );
      await notify(tx, ctx.userId, ctx.schoolId, {
        kind: 'communication',
        targetId: id,
        userIds: recipientIds,
      });
      // The signature registers the circular in the protocol, outgoing, in the same transaction.
      const protocol = await registerProtocolEntry(tx, ctx, {
        direction: 'outgoing',
        correspondent: `Destinatari della circolare n. ${number}`,
        subject: `Circolare n. ${number}: ${row.title}`,
        classId: await titolarioClass(tx, ctx, CIRCULAR_CLASS_CODE, 'Circolari'),
        circularId: id,
        reserved: false,
        reservedFor: [],
      });
      return {
        result: {
          id,
          number,
          schoolYearId: year.id,
          recipientCount: recipientIds.length,
          protocolSignature: protocol.signature,
        },
        record: {
          action: 'circular.publish',
          targetId: id,
          details: { number, schoolYearId: year.id, recipientCount: recipientIds.length },
        },
      };
    });
  }

  /** The register of the circulars of a school year, by number. */
  list(ctx: SchoolContext, schoolYearId: string): Promise<Communication[]> {
    requireCircularsStaff(ctx);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({ c: communications, author: AUTHOR_NAME })
        .from(communications)
        .innerJoin(users, eq(users.id, communications.authorId))
        .where(and(eq(communications.schoolYearId, schoolYearId), isNotNull(communications.number)))
        .orderBy(asc(communications.number));
      return rows.map(({ c, author }) => toCommunication(c, author, null));
    });
  }

  /** A recipient declares their adhesion; a new answer replaces the previous one. */
  answer(ctx: SchoolContext, id: string, input: AnswerAdhesion): Promise<AdhesionReceipt> {
    return this.actions.write(ctx, async (tx) => {
      const row = await this.addressedToMe(tx, ctx, id);
      if (row.cancelledAt)
        throw unprocessable('communication_withdrawn', 'La comunicazione è stata ritirata.');
      const check = checkAdhesionAnswer(
        { kind: row.adhesionKind, dueOn: row.adhesionDueOn },
        input.choice,
        todayInItaly(),
      );
      if (!check.ok) throw unprocessable(check.reason, ANSWER_REFUSALS[check.reason]);
      // A circular whose adhesion the school collects only on paper is declared on the sheet.
      const allowed = checkRegisterAdhesion((await circularPaperPolicyOf(tx)).adhesion);
      if (!allowed.ok)
        throw unprocessable(
          allowed.reason,
          'Questa adesione si dichiara sul foglio, in segreteria o in sala docenti.',
        );
      const answeredAt = new Date();
      await tx.insert(communicationAdhesions).values({
        id: newId('communicationAdhesion'),
        schoolId: ctx.schoolId,
        communicationId: id,
        userId: ctx.userId,
        choice: input.choice,
        createdAt: answeredAt,
      });
      return {
        result: { choice: input.choice, answeredAt: answeredAt.toISOString() },
        record: { action: 'communication.adhesion', targetId: id, details: input },
      };
    });
  }

  /**
   * Who answered what, and who has not answered: for the author and the administration. Who
   * strikes is about a person's union action: for a strike only the personnel matters (presidenza,
   * DSGA, personnel office) read the names, and every read is audited.
   */
  adhesions(ctx: SchoolContext, id: string): Promise<Adhesions> {
    return this.actions.write(ctx, async (tx) => {
      const row = await this.managed(tx, ctx, id);
      if (!row.adhesionKind)
        throw unprocessable('no_adhesion_requested', ANSWER_REFUSALS.no_adhesion_requested);
      if (row.adhesionKind === 'strike' && !hasCapability(ctx, 'staff.admin'))
        throw forbidden(
          'staff_admin_required',
          'Le adesioni allo sciopero le vedono la presidenza, il DSGA e l’ufficio del personale.',
        );
      const recipients = await tx
        .select({ userId: communicationRecipients.userId, displayName: users.displayName })
        .from(communicationRecipients)
        .innerJoin(users, eq(users.id, communicationRecipients.userId))
        .where(eq(communicationRecipients.communicationId, id));
      const answers = await tx
        .select({
          userId: communicationAdhesions.userId,
          choice: communicationAdhesions.choice,
          answeredAt: communicationAdhesions.createdAt,
          recordedBy: communicationAdhesions.recordedBy,
        })
        .from(communicationAdhesions)
        .where(eq(communicationAdhesions.communicationId, id));
      const channeled = answers.map((a) => ({ ...a, onPaper: a.recordedBy !== null }));
      const latest = latestAnswers(channeled);
      const list = recipients.map((r) => {
        const answer = latest.get(r.userId);
        return {
          ...r,
          choice: answer?.choice ?? null,
          answeredAt: answer?.answeredAt.toISOString() ?? null,
          where: answer ? (answer.onPaper ? 'paper' : 'register') : null,
          recordedBy: answer?.recordedBy ?? null,
        };
      });
      list.sort(
        (a, b) =>
          Number(a.choice !== null) - Number(b.choice !== null) ||
          a.displayName.localeCompare(b.displayName, 'it'),
      );
      return {
        result: {
          kind: row.adhesionKind,
          dueOn: row.adhesionDueOn,
          closed: isPastDue(row.adhesionDueOn, todayInItaly()),
          summary: adhesionSummary(
            recipients.map((r) => r.userId),
            answers,
          ),
          channel:
            row.number !== null
              ? (await circularPaperPolicyOf(tx)).adhesion
              : ('register' as const),
          byChannel: adhesionsByChannel(
            recipients.map((r) => r.userId),
            channeled,
          ),
          recipients: list,
        },
        record: { action: 'communication.adhesions_read', targetId: id, details: {} },
      };
    });
  }

  /**
   * After a strike circular: from the declarations of who joins, the timetable hours they would
   * teach on `date` are not guaranteed. The presidenza publishes to the families of each class
   * touched a communication with those hours (L. 146/1990: families are told in advance).
   */
  strikeNotice(ctx: SchoolContext, id: string, input: StrikeNoticeRequest): Promise<StrikeNotices> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    const today = todayInItaly();
    return this.actions.write(ctx, async (tx) => {
      const row = await this.managed(tx, ctx, id);
      if (row.adhesionKind !== 'strike')
        throw unprocessable(
          'not_a_strike',
          'Questa circolare non chiede l’adesione a uno sciopero.',
        );
      if (row.cancelledAt)
        throw unprocessable('communication_withdrawn', 'La comunicazione è stata ritirata.');
      const answers = await tx
        .select({
          userId: communicationAdhesions.userId,
          choice: communicationAdhesions.choice,
          answeredAt: communicationAdhesions.createdAt,
        })
        .from(communicationAdhesions)
        .where(eq(communicationAdhesions.communicationId, id));
      const joining = [...latestAnswers(answers).entries()]
        .filter(([, a]) => a.choice === 'join')
        .map(([userId]) => userId);
      const entries = joining.length
        ? await tx
            .select({ entry: timetableEntries })
            .from(timetableEntries)
            .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
            .where(inArray(teachings.teacherId, joining))
        : [];
      const touched = unguaranteedHours(
        entriesOn(
          entries.map((e) => e.entry),
          input.date,
        ),
      );
      const classes = touched.length
        ? await tx
            .select()
            .from(classGroups)
            .where(
              inArray(
                classGroups.id,
                touched.map((t) => t.classGroupId),
              ),
            )
        : [];
      const dateLabel = new Intl.DateTimeFormat('it-IT', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(`${input.date}T00:00:00Z`));
      const notices: StrikeNotices['notices'] = [];
      for (const t of touched) {
        const cls = classes.find((c) => c.id === t.classGroupId);
        if (!cls) continue;
        const audience = {
          scope: 'class' as const,
          classGroupId: cls.id,
          include: ['guardians' as const],
        };
        const recipientIds = await resolveAudience(tx, audience, today);
        if (recipientIds.length === 0) continue;
        const noticeId = newId('communication');
        const { scope, ...selection } = audience;
        await tx.insert(communications).values({
          id: noticeId,
          schoolId: ctx.schoolId,
          authorId: ctx.userId,
          scope,
          classGroupId: cls.id,
          audience: selection,
          title: `Sciopero del ${dateLabel}: ore non garantite`,
          body: strikeNoticeText(dateLabel, `${cls.level}ª ${cls.section}`, t.slots),
        });
        await tx.insert(communicationRecipients).values(
          recipientIds.map((userId) => ({
            schoolId: ctx.schoolId,
            communicationId: noticeId,
            userId,
          })),
        );
        await notify(tx, ctx.userId, ctx.schoolId, {
          kind: 'communication',
          targetId: noticeId,
          userIds: recipientIds,
        });
        notices.push({
          classGroupId: cls.id,
          communicationId: noticeId,
          slots: t.slots,
          recipientCount: recipientIds.length,
        });
      }
      return {
        result: { date: input.date, notices },
        record: {
          action: 'circular.strike_notice',
          targetId: id,
          details: { date: input.date, classes: notices.length },
        },
      };
    });
  }

  /**
   * A reminder (sollecito) to who has not acknowledged yet: in the register, or on the paper
   * sheet where the school takes it (HYB-3).
   */
  remind(ctx: SchoolContext, id: string): Promise<Reminded> {
    return this.actions.write(ctx, async (tx) => {
      const row = await this.managed(tx, ctx, id);
      if (row.cancelledAt)
        throw unprocessable('communication_withdrawn', 'La comunicazione è stata ritirata.');
      const pending = await tx
        .select({ userId: communicationRecipients.userId })
        .from(communicationRecipients)
        .where(
          and(
            eq(communicationRecipients.communicationId, id),
            isNull(communicationRecipients.readAt),
          ),
        );
      const circular = row.number !== null;
      const channel = (await circularPaperPolicyOf(tx)).acknowledgement;
      const paperOf = await standingPaperReads(
        tx,
        id,
        pending.map((r) => r.userId),
      );
      const unread = toRemind(
        pending.map((r) => ({
          userId: r.userId,
          progress: readProgress(
            { readAt: null, paperAt: paperOf(r.userId)?.recordedAt ?? null },
            channel,
            circular,
          ),
        })),
      ).map((userId) => ({ userId }));
      const notified = await notify(tx, ctx.userId, ctx.schoolId, {
        kind: 'communication',
        targetId: id,
        userIds: unread.map((r) => r.userId),
      });
      return {
        result: { notified: unread.length },
        record: {
          action: 'communication.remind',
          targetId: id,
          details: { unread: unread.length, queued: notified },
        },
      };
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  /** A published communication addressed to me; anything else is the same 404. */
  private async addressedToMe(tx: TenantTransaction, ctx: SchoolContext, id: string) {
    const [found] = await tx
      .select({ row: communications })
      .from(communications)
      .innerJoin(
        communicationRecipients,
        and(
          eq(communicationRecipients.communicationId, communications.id),
          eq(communicationRecipients.userId, ctx.userId),
        ),
      )
      .where(eq(communications.id, id));
    if (!found) throw notFound('communication_not_found', 'Comunicazione inesistente.');
    return found.row;
  }

  private managed(tx: TenantTransaction, ctx: SchoolContext, id: string) {
    return managedCommunication(tx, ctx, id);
  }
}

/**
 * A published communication I wrote, or one the administration follows; the office that drafts
 * circulars follows the numbered circulars, not a teacher's message to the families of a class.
 */
export async function managedCommunication(
  tx: TenantTransaction,
  ctx: SchoolContext,
  id: string,
): Promise<typeof communications.$inferSelect> {
  const [row] = await tx.select().from(communications).where(eq(communications.id, id));
  if (!row || row.status === 'draft')
    throw notFound('communication_not_found', 'Comunicazione inesistente.');
  const office = row.number !== null && hasCapability(ctx, 'circulars.draft');
  if (!isAdmin(ctx) && row.authorId !== ctx.userId && !office)
    throw forbidden(
      'not_your_communication',
      'La segue chi ha scritto la comunicazione o la presidenza.',
    );
  return row;
}

function requireDrafter(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'circulars.draft'))
    throw forbidden(
      'circular_drafter_required',
      'Le circolari le prepara la segreteria o la presidenza.',
    );
}

function requireCircularsStaff(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'circulars.draft') && !hasCapability(ctx, 'circulars.sign'))
    throw forbidden(
      'circular_drafter_required',
      'Le circolari le prepara la segreteria o la presidenza.',
    );
}

/** The audience as chosen, from the stored scope and selection. */
function audienceOf(row: typeof communications.$inferSelect): Audience {
  return AudienceSchema.parse({ ...(row.audience as object), scope: row.scope });
}
