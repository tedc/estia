import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  Communication,
  CommunicationPage,
  CreatedResponse,
  PageQuery,
  PublishCommunication,
  PublishedCommunication,
  ReadReceipt,
  Receipts,
} from '@registro/contracts';
import {
  classEvents,
  communicationAdhesions,
  communicationRecipients,
  communications,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  type AdhesionChoice,
  adhesionChoices,
  type CircularPaperPolicy,
  checkRegisterRead,
  DEFAULT_CIRCULAR_PAPER_POLICY,
  inRegister,
  isPastDue,
  latestAnswers,
  mayPublish,
  newId,
  readCounts,
  readProgress,
} from '@registro/domain';
import { and, asc, desc, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { hasCapability, isAdmin, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { notify } from '../common/notify';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { circularPaperPolicyOf, publishPolicyOf } from '../school-settings/criteria';
import { resolveAudience } from './audience';
import { myPaperReads, standingPaperReads } from './circular-paper';
import { publisherFor } from './publisher';

/** The author's name as it was when the act was written (SEC-6); older rows: today's name. */
const AUTHOR_NAME = sql<string>`coalesce(${communications.authorName}, ${users.displayName})`;

const PUBLISH_REFUSALS = {
  admin_required: 'Queste comunicazioni le pubblica la presidenza o la segreteria.',
  class_teacher_required: 'Solo i docenti della classe possono scriverle.',
  class_coordinator_required: 'Qui alla classe scrive il suo coordinatore o la presidenza.',
  site_head_required: 'Al plesso scrive il suo referente di plesso o la presidenza.',
  staff_required: 'Solo il personale della scuola può pubblicare comunicazioni.',
} as const;

/**
 * Communications with a read receipt per recipient. Recipients are resolved to people when
 * publishing and stored: who had to read it stays known even if classes or roles change later.
 */
@Injectable()
export class CommunicationsService {
  constructor(private readonly actions: SchoolActions) {}

  publish(ctx: SchoolContext, input: PublishCommunication): Promise<PublishedCommunication> {
    const id = newId('communication');
    const today = todayInItaly();
    return this.actions.write(ctx, async (tx) => {
      const { audience } = input;
      const policy = await publishPolicyOf(tx);
      const decision = mayPublish(
        audience.scope,
        await publisherFor(tx, ctx, audience, policy, today),
        policy,
      );
      if (!decision.ok) throw forbidden(decision.reason, PUBLISH_REFUSALS[decision.reason]);

      const recipientIds = await resolveAudience(tx, audience, today);
      if (recipientIds.length === 0)
        throw unprocessable('no_recipients', 'Nessuna persona corrisponde ai destinatari scelti.');

      const { scope, ...selection } = audience;
      await tx.insert(communications).values({
        id,
        schoolId: ctx.schoolId,
        authorId: ctx.userId,
        scope,
        classGroupId: audience.scope === 'class' ? audience.classGroupId : null,
        campusId: audience.scope === 'campus' ? audience.campusId : null,
        audience: selection,
        title: input.title,
        body: input.body,
      });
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
      return {
        result: { id, recipientCount: recipientIds.length },
        record: {
          action: 'communication.publish',
          targetId: id,
          details: { scope, recipientCount: recipientIds.length },
        },
      };
    });
  }

  /** The communications addressed to me, newest first, with my read receipt. */
  mine(ctx: SchoolContext): Promise<Communication[]> {
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({
          c: communications,
          author: AUTHOR_NAME,
          readAt: communicationRecipients.readAt,
        })
        .from(communicationRecipients)
        .innerJoin(communications, eq(communications.id, communicationRecipients.communicationId))
        .innerJoin(users, eq(users.id, communications.authorId))
        .where(eq(communicationRecipients.userId, ctx.userId))
        .orderBy(desc(communications.createdAt));
      const choices = await myChoices(
        tx,
        ctx.userId,
        rows.filter((r) => r.c.adhesionKind).map((r) => r.c.id),
      );
      const mine = await this.mineOnPaper(
        tx,
        ctx,
        rows.map((r) => r.c),
      );
      return rows.map((r) =>
        toCommunication(r.c, r.author, r.readAt, choices.get(r.c.id), mine(r.c.id)),
      );
    });
  }

  /**
   * My communications a page at a time, newest first. The cursor is the position of the last
   * one returned (time and id), so a communication published meanwhile shifts nothing.
   */
  minePage(ctx: SchoolContext, query: PageQuery): Promise<CommunicationPage> {
    const after = query.cursor ? decodeCursor(query.cursor) : null;
    // Postgres keeps microseconds, the cursor milliseconds: compare at the cursor's precision.
    const at = sql<Date>`date_trunc('milliseconds', ${communications.createdAt})`;
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({
          c: communications,
          author: AUTHOR_NAME,
          readAt: communicationRecipients.readAt,
        })
        .from(communicationRecipients)
        .innerJoin(communications, eq(communications.id, communicationRecipients.communicationId))
        .innerJoin(users, eq(users.id, communications.authorId))
        .where(
          and(
            eq(communicationRecipients.userId, ctx.userId),
            after
              ? or(
                  sql`${at} < ${after.at.toISOString()}::timestamptz`,
                  and(
                    sql`${at} = ${after.at.toISOString()}::timestamptz`,
                    lt(communications.id, after.id),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(at), desc(communications.id))
        .limit(query.limit + 1);
      const page = rows.slice(0, query.limit);
      const choices = await myChoices(
        tx,
        ctx.userId,
        page.filter((r) => r.c.adhesionKind).map((r) => r.c.id),
      );
      const mine = await this.mineOnPaper(
        tx,
        ctx,
        page.map((r) => r.c),
      );
      const last = page.at(-1);
      return {
        items: page.map((r) =>
          toCommunication(r.c, r.author, r.readAt, choices.get(r.c.id), mine(r.c.id)),
        ),
        nextCursor:
          rows.length > query.limit && last ? encodeCursor(last.c.createdAt, last.c.id) : null,
      };
    });
  }

  /** What I published (drafts of circulars aside), newest first: their receipts are mine to follow. */
  sent(ctx: SchoolContext): Promise<Communication[]> {
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({ c: communications, author: AUTHOR_NAME })
        .from(communications)
        .innerJoin(users, eq(users.id, communications.authorId))
        .where(and(eq(communications.authorId, ctx.userId), eq(communications.status, 'published')))
        .orderBy(desc(communications.createdAt));
      return rows.map((r) => toCommunication(r.c, r.author, null, undefined));
    });
  }

  get(ctx: SchoolContext, id: string): Promise<Communication> {
    return this.actions.read(ctx, async (tx) => {
      const { row, author, receipt } = await this.visible(tx, ctx, id);
      const choices = row.adhesionKind ? await myChoices(tx, ctx.userId, [id]) : new Map();
      const policy = await circularPaperPolicyOf(tx);
      const onPaper = receipt ? await myPaperReads(tx, ctx.userId, [id]) : new Map<string, Date>();
      return toCommunication(row, author, receipt?.readAt ?? null, choices.get(id), {
        policy,
        recipient: Boolean(receipt),
        readOnPaperAt: onPaper.get(id) ?? null,
      });
    });
  }

  /**
   * Presa visione: recorded once; asking again returns the first time. A circular the school
   * takes only on paper is signed on the sheet, not here (HYB-3).
   */
  async markRead(ctx: SchoolContext, id: string): Promise<ReadReceipt> {
    const existing = await this.actions.read(ctx, (tx) => this.receiptOf(tx, ctx, id));
    if (existing.readAt) return { readAt: existing.readAt.toISOString() };
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select({ number: communications.number })
        .from(communications)
        .where(eq(communications.id, id));
      const allowed = checkRegisterRead(
        (await circularPaperPolicyOf(tx)).acknowledgement,
        row?.number != null,
      );
      if (!allowed.ok)
        throw unprocessable(
          allowed.reason,
          'Questa circolare si firma sul foglio in segreteria o in sala docenti.',
        );
      const readAt = new Date();
      await tx
        .update(communicationRecipients)
        .set({ readAt })
        .where(
          and(
            eq(communicationRecipients.communicationId, id),
            eq(communicationRecipients.userId, ctx.userId),
          ),
        );
      return {
        result: { readAt: readAt.toISOString() },
        record: { action: 'communication.read', targetId: id },
      };
    });
  }

  /** Who has read and who has not: for the author and the administration. */
  receipts(ctx: SchoolContext, id: string): Promise<Receipts> {
    return this.actions.read(ctx, async (tx) => {
      const [row] = await tx.select().from(communications).where(eq(communications.id, id));
      if (!row || row.status === 'draft')
        throw notFound('communication_not_found', 'Comunicazione inesistente.');
      // The office that drafts circulars follows the numbered ones, not every message.
      const office = row.number !== null && hasCapability(ctx, 'circulars.draft');
      if (!isAdmin(ctx) && row.authorId !== ctx.userId && !office)
        throw forbidden(
          'not_your_communication',
          'Le prese visione le vede chi ha scritto la comunicazione o la presidenza.',
        );
      const recipients = await tx
        .select({
          userId: communicationRecipients.userId,
          displayName: users.displayName,
          readAt: communicationRecipients.readAt,
        })
        .from(communicationRecipients)
        .innerJoin(users, eq(users.id, communicationRecipients.userId))
        .where(eq(communicationRecipients.communicationId, id));
      const circular = row.number !== null;
      const channel = circular ? (await circularPaperPolicyOf(tx)).acknowledgement : 'register';
      const paperOf = await standingPaperReads(
        tx,
        id,
        recipients.map((r) => r.userId),
      );
      const traced = recipients.map((r) => {
        const paperRecord = paperOf(r.userId);
        const progress = readProgress(
          { readAt: r.readAt?.toISOString() ?? null, paperAt: paperRecord?.recordedAt ?? null },
          channel,
          circular,
        );
        return { ...r, paperRecord, progress };
      });
      traced.sort(
        (a, b) =>
          Number(a.progress.where !== null) - Number(b.progress.where !== null) ||
          a.displayName.localeCompare(b.displayName, 'it'),
      );
      const counts = readCounts(traced.map((r) => r.progress));
      const readInClass = await tx
        .select({
          classEventId: classEvents.id,
          classGroupId: classEvents.classGroupId,
          date: classEvents.date,
          fromSlot: classEvents.fromSlot,
        })
        .from(classEvents)
        .where(and(eq(classEvents.communicationId, id), isNull(classEvents.cancelledAt)))
        .orderBy(asc(classEvents.date));
      return {
        ...counts,
        channel,
        recipients: traced.map((r) => ({
          userId: r.userId,
          displayName: r.displayName,
          readAt: r.readAt?.toISOString() ?? null,
          paperRecord: r.paperRecord,
          where: r.progress.where,
        })),
        ackDueOn: row.ackDueOn,
        pastDue: isPastDue(row.ackDueOn, todayInItaly()) && counts.unread > 0,
        missing: traced
          .filter((r) => r.progress.where === null)
          .map((r) => ({ userId: r.userId, displayName: r.displayName })),
        readInClass,
      };
    });
  }

  withdraw(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(communications).where(eq(communications.id, id));
      if (!row) throw notFound('communication_not_found', 'Comunicazione inesistente.');
      // A draft is discarded by its author, the office or the principal who would sign it.
      const mayDiscard =
        row.status === 'draft' &&
        (hasCapability(ctx, 'circulars.draft') || hasCapability(ctx, 'circulars.sign'));
      if (!isAdmin(ctx) && row.authorId !== ctx.userId && !mayDiscard)
        throw forbidden(
          'not_your_communication',
          'Può ritirare la comunicazione solo chi l’ha scritta o la presidenza.',
        );
      if (row.cancelledAt)
        throw unprocessable('already_withdrawn', 'La comunicazione è già stata ritirata.');
      await tx
        .update(communications)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(communications.id, id));
      return {
        result: { id },
        record: { action: 'communication.withdraw', targetId: id, details: input },
      };
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  /** The school's choice and my signatures on the sheets, for a list of my communications. */
  private async mineOnPaper(
    tx: TenantTransaction,
    ctx: SchoolContext,
    rows: readonly (typeof communications.$inferSelect)[],
  ): Promise<(id: string) => PaperView> {
    const policy = await circularPaperPolicyOf(tx);
    const onPaper = await myPaperReads(
      tx,
      ctx.userId,
      rows.filter((r) => r.number !== null).map((r) => r.id),
    );
    return (id) => ({ policy, recipient: true, readOnPaperAt: onPaper.get(id) ?? null });
  }

  private async receiptOf(tx: TenantTransaction, ctx: SchoolContext, id: string) {
    const [receipt] = await tx
      .select()
      .from(communicationRecipients)
      .where(
        and(
          eq(communicationRecipients.communicationId, id),
          eq(communicationRecipients.userId, ctx.userId),
        ),
      );
    if (!receipt) throw notFound('communication_not_found', 'Comunicazione inesistente.');
    return receipt;
  }

  /** A communication I may read: as a recipient, as its author, or as the administration. */
  private async visible(tx: TenantTransaction, ctx: SchoolContext, id: string) {
    const [found] = await tx
      .select({ row: communications, author: AUTHOR_NAME })
      .from(communications)
      .innerJoin(users, eq(users.id, communications.authorId))
      .where(eq(communications.id, id));
    // Not a recipient, author or admin: the same 404 as a missing one, to reveal nothing.
    // A draft is not a communication yet: it is read through the drafts of the circulars.
    if (!found || found.row.status === 'draft')
      throw notFound('communication_not_found', 'Comunicazione inesistente.');
    const [receipt] = await tx
      .select()
      .from(communicationRecipients)
      .where(
        and(
          eq(communicationRecipients.communicationId, id),
          eq(communicationRecipients.userId, ctx.userId),
        ),
      );
    if (!receipt && !isAdmin(ctx) && found.row.authorId !== ctx.userId)
      throw notFound('communication_not_found', 'Comunicazione inesistente.');
    return { ...found, receipt };
  }
}

function encodeCursor(at: Date, id: string): string {
  return Buffer.from(`${at.toISOString()}|${id}`).toString('base64url');
}

function decodeCursor(cursor: string): { at: Date; id: string } {
  const [iso, id] = Buffer.from(cursor, 'base64url').toString().split('|');
  const at = new Date(iso ?? '');
  if (!id || Number.isNaN(at.getTime()))
    throw badRequest('invalid_cursor', 'Cursore non valido: riparti dalla prima pagina.');
  return { at, id };
}

/** My latest adhesion answer for each of these communications. */
export async function myChoices(
  tx: TenantTransaction,
  userId: string,
  communicationIds: string[],
): Promise<Map<string, AdhesionChoice>> {
  if (communicationIds.length === 0) return new Map();
  const rows = await tx
    .select({
      communicationId: communicationAdhesions.communicationId,
      userId: communicationAdhesions.userId,
      choice: communicationAdhesions.choice,
      answeredAt: communicationAdhesions.createdAt,
    })
    .from(communicationAdhesions)
    .where(
      and(
        eq(communicationAdhesions.userId, userId),
        inArray(communicationAdhesions.communicationId, communicationIds),
      ),
    );
  const result = new Map<string, AdhesionChoice>();
  for (const id of communicationIds) {
    const latest = latestAnswers(rows.filter((r) => r.communicationId === id)).get(userId);
    if (latest) result.set(id, latest.choice);
  }
  return result;
}

/** What a reader sees of the paper side of a communication (HYB-3). */
export interface PaperView {
  policy: CircularPaperPolicy;
  /** The reader is a recipient. */
  recipient: boolean;
  /** When the office recorded the reader's signature on the sheet. */
  readOnPaperAt: Date | null;
}

const NOT_A_RECIPIENT: PaperView = {
  policy: DEFAULT_CIRCULAR_PAPER_POLICY,
  recipient: false,
  readOnPaperAt: null,
};

export function toCommunication(
  row: typeof communications.$inferSelect,
  authorName: string,
  readAt: Date | null,
  myChoice: AdhesionChoice | undefined = undefined,
  paper: PaperView = NOT_A_RECIPIENT,
): Communication {
  const circular = row.number !== null;
  const progress = readProgress(
    { readAt: readAt?.toISOString() ?? null, paperAt: paper.readOnPaperAt?.toISOString() ?? null },
    paper.policy.acknowledgement,
    circular,
  );
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    authorId: row.authorId,
    authorName,
    scope: row.scope,
    classGroupId: row.classGroupId,
    publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
    readAt: readAt?.toISOString() ?? null,
    readOnPaperAt: paper.recipient ? (paper.readOnPaperAt?.toISOString() ?? null) : null,
    askRead: paper.recipient && row.cancelledAt === null && progress.askInRegister,
    consentFormId: row.consentFormId,
    cancellation: cancellationOf(row),
    campusId: row.campusId,
    number: row.number,
    schoolYearId: row.schoolYearId,
    publishedBy: row.publishedBy,
    ackDueOn: row.ackDueOn,
    adhesion: row.adhesionKind
      ? {
          kind: row.adhesionKind,
          choices: [...adhesionChoices(row.adhesionKind)],
          dueOn: row.adhesionDueOn,
          myChoice: myChoice ?? null,
          inRegister: !circular || inRegister(paper.policy.adhesion),
        }
      : null,
  };
}
