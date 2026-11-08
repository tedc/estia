import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  Notice,
  NoticeListQuery,
  PublicationReport,
  PublishedNotice,
  PublishNotice,
} from '@registro/contracts';
import {
  attachments,
  bodyMeetings,
  communications,
  deliberations,
  protocolEntries,
  publicNotices,
  schools,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  deliberationReference,
  newId,
  protocolYearOf,
  publicationDays,
  publicationPeriod,
  publicationReport,
  publicNoticeSignature,
  publicNoticeStatus,
} from '@registro/domain';
import { and, desc, eq, inArray, isNull, max, type SQL, sql } from 'drizzle-orm';
import { hasCapability, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { lockAct } from '../common/locks';
import { STORAGE } from '../common/tokens';
import { mayReadReserved } from '../protocol/reserved';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { alboPublicationDaysOf } from '../school-settings/criteria';
import type { FileStorage } from '../storage/file-storage';

/**
 * The albo online (L. 69/2009, art. 32): the office publishes acts for a period; when it ends
 * they are in the historical archive, from the dates alone. Who answers for publication (the
 * principal, the DSGA) annuls an act with a reason; the annulment stays on the albo.
 */
@Injectable()
export class AlboService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(STORAGE) private readonly storage: FileStorage,
  ) {}

  /**
   * Publishes an act. An act from the protocol, without a fingerprint of its own, takes the
   * registered document of the entry: the same bytes, the same fingerprint, no new upload.
   */
  async publish(ctx: SchoolContext, input: PublishNotice): Promise<PublishedNotice> {
    requirePublisher(ctx);
    if (
      input.originalSha256 &&
      (!input.documentSha256 || input.originalSha256 === input.documentSha256)
    )
      throw badRequest(
        'original_needs_redacted',
        'L’originale accompagna una versione oscurata diversa, da pubblicare.',
      );
    const source =
      input.protocolEntryId && !input.documentSha256
        ? await this.actions.read(ctx, (tx) =>
            protocolDocument(tx, ctx, input.protocolEntryId as string),
          )
        : null;
    const copy = source
      ? { ...source, id: newId('attachment'), body: await this.storage.get(source.storageKey) }
      : null;
    if (copy) await this.storage.put(`${ctx.schoolId}/${copy.id}`, copy.body, copy.contentType);
    return this.write(
      ctx,
      { ...input, documentSha256: input.documentSha256 ?? copy?.sha256 },
      copy,
    );
  }

  /**
   * An approved deliberation on the albo in one step: the act cites it, its text is the published
   * document (plain text, with the votes). A deliberation goes on the albo once.
   */
  async publishDeliberation(ctx: SchoolContext, deliberationId: string): Promise<PublishedNotice> {
    requirePublisher(ctx);
    const found = await this.actions.read(ctx, async (tx) => {
      const [row] = await tx
        .select({ d: deliberations, at: bodyMeetings.scheduledAt })
        .from(deliberations)
        .innerJoin(bodyMeetings, eq(bodyMeetings.id, deliberations.meetingId))
        .where(eq(deliberations.id, deliberationId));
      return row ?? null;
    });
    if (!found) throw notFound('deliberation_not_found', 'Delibera inesistente.');
    if (found.d.outcome !== 'approved')
      throw unprocessable('deliberation_not_approved', 'Si pubblica una delibera approvata.');
    const reference = deliberationReference(found.d.number, todayInItaly(found.at));
    const body = Buffer.from(
      `${reference}\n\n${found.d.title}\n\n${found.d.text}\n\n` +
        `Favorevoli ${found.d.votesFor}, contrari ${found.d.votesAgainst}, astenuti ${found.d.abstentions}.\n`,
      'utf8',
    );
    const copy = {
      id: newId('attachment'),
      filename: `delibera-${found.d.number}.txt`,
      contentType: 'text/plain; charset=utf-8',
      sizeBytes: body.length,
      sha256: createHash('sha256').update(body).digest('hex'),
    };
    await this.storage.put(`${ctx.schoolId}/${copy.id}`, body, copy.contentType);
    return this.write(
      ctx,
      {
        kind: 'deliberation',
        subject: `${reference}: ${found.d.title}`,
        deliberationId,
        documentSha256: copy.sha256,
      },
      copy,
    );
  }

  private write(
    ctx: SchoolContext,
    input: PublishNotice,
    copy: {
      id: string;
      filename: string;
      contentType: string;
      sizeBytes: number;
      sha256: string;
    } | null,
  ): Promise<PublishedNotice> {
    const today = todayInItaly();
    const from = input.publishedFrom ?? today;
    if (from < today)
      throw unprocessable(
        'publication_in_the_past',
        'La pubblicazione non può iniziare prima di oggi.',
      );
    return this.actions.write(ctx, async (tx) => {
      await requireReferences(tx, input);
      // The school's days for the kind (regulation of its albo), unless the publisher says.
      const days = publicationDays(input.kind, await alboPublicationDaysOf(tx), input.days);
      const period = publicationPeriod(from, days);
      // A deliberation goes on the albo once (an annulled act may be published again).
      if (input.deliberationId) {
        await lockAct(tx, 'albo_deliberation', input.deliberationId);
        const [already] = await tx
          .select({ id: publicNotices.id })
          .from(publicNotices)
          .where(
            and(
              eq(publicNotices.deliberationId, input.deliberationId),
              isNull(publicNotices.cancelledAt),
            ),
          )
          .limit(1);
        if (already) throw unprocessable('already_published', 'La delibera è già all’albo.');
      }
      // Numbered under a lock per school and year, read after the lock, as protocol entries.
      let year = protocolYearOf(todayInItaly());
      await lockYear(tx, ctx.schoolId, year);
      let registeredAt = new Date();
      if (protocolYearOf(todayInItaly(registeredAt)) !== year) {
        year = protocolYearOf(todayInItaly(registeredAt));
        await lockYear(tx, ctx.schoolId, year);
        registeredAt = new Date();
      }
      const [last] = await tx
        .select({ number: max(publicNotices.number) })
        .from(publicNotices)
        .where(eq(publicNotices.year, year));
      const number = (last?.number ?? 0) + 1;
      const id = newId('publicNotice');
      await tx.insert(publicNotices).values({
        id,
        schoolId: ctx.schoolId,
        year,
        number,
        registeredAt,
        publishedBy: ctx.userId,
        kind: input.kind,
        subject: input.subject,
        publishedFrom: period.from,
        publishedUntil: period.until,
        protocolEntryId: input.protocolEntryId ?? null,
        deliberationId: input.deliberationId ?? null,
        circularId: input.circularId ?? null,
        documentSha256: input.documentSha256 ?? null,
        originalSha256: input.originalSha256 ?? null,
      });
      if (copy)
        await tx.insert(attachments).values({
          id: copy.id,
          schoolId: ctx.schoolId,
          ownerKind: 'public_notice',
          ownerId: id,
          filename: copy.filename,
          contentType: copy.contentType,
          sizeBytes: copy.sizeBytes,
          sha256: copy.sha256,
          storageKey: `${ctx.schoolId}/${copy.id}`,
          uploadedBy: ctx.userId,
        });
      return {
        result: {
          id,
          number,
          year,
          signature: publicNoticeSignature(number, year),
          publishedFrom: period.from,
          publishedUntil: period.until,
        },
        record: {
          action: 'albo.publish',
          targetId: id,
          details: { number, year, kind: input.kind, ...period, sha256: input.documentSha256 },
        },
      };
    });
  }

  list(ctx: SchoolContext, query: NoticeListQuery): Promise<Notice[]> {
    requireReader(ctx);
    return this.actions.read(ctx, (tx) =>
      noticesWhere(tx, query.year ? eq(publicNotices.year, query.year) : undefined),
    );
  }

  notice(ctx: SchoolContext, id: string): Promise<Notice> {
    requireReader(ctx);
    return this.actions.read(ctx, async (tx) => {
      const [found] = await noticesWhere(tx, eq(publicNotices.id, id));
      if (!found) throw notFound('notice_not_found', 'Atto dell’albo inesistente.');
      return found;
    });
  }

  /** The referto: the act stayed on the albo for its whole period (only after it ended). */
  report(ctx: SchoolContext, id: string): Promise<PublicationReport> {
    requireReader(ctx);
    return this.actions.read(ctx, async (tx) => {
      const [found] = await noticesWhere(tx, eq(publicNotices.id, id));
      if (!found) throw notFound('notice_not_found', 'Atto dell’albo inesistente.');
      const [school] = await tx.select({ name: schools.name }).from(schools);
      const today = todayInItaly();
      const result = publicationReport(
        {
          signature: found.signature,
          subject: found.subject,
          publishedFrom: found.publishedFrom,
          publishedUntil: found.publishedUntil,
          cancelled: found.status === 'cancelled',
          documentSha256: found.documentSha256,
        },
        school?.name ?? '',
        today,
      );
      if (!result.ok)
        throw unprocessable(
          result.reason,
          result.reason === 'notice_cancelled'
            ? 'La pubblicazione è stata annullata: non c’è un referto.'
            : 'Il referto si rilascia alla fine del periodo di pubblicazione.',
        );
      return {
        noticeId: found.id,
        signature: found.signature,
        subject: found.subject,
        publishedFrom: found.publishedFrom,
        publishedUntil: found.publishedUntil,
        days: result.days,
        documentSha256: found.documentSha256,
        statement: result.statement,
        issuedOn: today,
      };
    });
  }

  /** Annulled with a reason by who answers for publication; the act stays, marked, on the albo. */
  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    if (!hasCapability(ctx, 'albo.cancel'))
      throw forbidden(
        'albo_cancel_required',
        'Annulla una pubblicazione il responsabile: il dirigente o il DSGA.',
      );
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(publicNotices).where(eq(publicNotices.id, id));
      if (!row) throw notFound('notice_not_found', 'Atto dell’albo inesistente.');
      if (row.cancelledAt)
        throw unprocessable('already_cancelled', 'La pubblicazione è già stata annullata.');
      await tx
        .update(publicNotices)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(publicNotices.id, id));
      return {
        result: { id },
        record: {
          action: 'albo.cancel',
          targetId: id,
          details: { number: row.number, year: row.year, ...input },
        },
      };
    });
  }
}

/** The acts an act of the albo publishes must exist in the school and stand. */
/** The registered document of a protocol entry, if it has its file; never a reserved one's. */
async function protocolDocument(tx: TenantTransaction, ctx: SchoolContext, entryId: string) {
  const [entry] = await tx.select().from(protocolEntries).where(eq(protocolEntries.id, entryId));
  if (!entry || !entry.documentSha256) return null;
  if (!mayReadReserved(ctx, entry))
    throw forbidden('reserved_entry', 'La registrazione è riservata.');
  const [file] = await tx
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.ownerKind, 'protocol_entry'),
        eq(attachments.ownerId, entryId),
        eq(attachments.sha256, entry.documentSha256),
      ),
    )
    .limit(1);
  return file ?? null;
}

async function requireReferences(tx: TenantTransaction, input: PublishNotice) {
  if (input.protocolEntryId) {
    const [row] = await tx
      .select({ cancelledAt: protocolEntries.cancelledAt })
      .from(protocolEntries)
      .where(eq(protocolEntries.id, input.protocolEntryId));
    if (!row) throw notFound('protocol_entry_not_found', 'Registrazione inesistente.');
    if (row.cancelledAt)
      throw unprocessable('protocol_entry_cancelled', 'La registrazione è stata annullata.');
  }
  if (input.deliberationId) {
    const [row] = await tx
      .select({ cancelledAt: deliberations.cancelledAt })
      .from(deliberations)
      .where(eq(deliberations.id, input.deliberationId));
    if (!row) throw notFound('deliberation_not_found', 'Delibera inesistente.');
    if (row.cancelledAt)
      throw unprocessable('deliberation_cancelled', 'La delibera è stata annullata.');
  }
  if (input.circularId) {
    const [row] = await tx
      .select({ number: communications.number })
      .from(communications)
      .where(eq(communications.id, input.circularId));
    if (!row) throw notFound('communication_not_found', 'Comunicazione inesistente.');
    if (row.number === null)
      throw unprocessable('circular_not_published', 'Si pubblica una circolare firmata.');
  }
}

async function noticesWhere(tx: TenantTransaction, where: SQL | undefined): Promise<Notice[]> {
  const rows = await tx
    .select({ n: publicNotices, by: users.displayName })
    .from(publicNotices)
    .innerJoin(users, eq(users.id, publicNotices.publishedBy))
    .where(where)
    .orderBy(desc(publicNotices.year), desc(publicNotices.number));
  const files = rows.length
    ? await tx
        .select({ id: attachments.id, ownerId: attachments.ownerId, kind: attachments.ownerKind })
        .from(attachments)
        .where(
          and(
            inArray(attachments.ownerKind, ['public_notice', 'public_notice_original']),
            inArray(
              attachments.ownerId,
              rows.map((r) => r.n.id),
            ),
          ),
        )
    : [];
  const fileOf = new Map(
    files.filter((f) => f.kind === 'public_notice').map((f) => [f.ownerId, f.id]),
  );
  const originalOf = new Map(
    files.filter((f) => f.kind === 'public_notice_original').map((f) => [f.ownerId, f.id]),
  );
  const today = todayInItaly();
  return rows.map(({ n, by }) => ({
    id: n.id,
    number: n.number,
    year: n.year,
    signature: publicNoticeSignature(n.number, n.year),
    publishedFrom: n.publishedFrom,
    publishedUntil: n.publishedUntil,
    kind: n.kind,
    subject: n.subject,
    status: publicNoticeStatus({ ...n, cancelled: n.cancelledAt !== null }, today),
    registeredAt: n.registeredAt.toISOString(),
    protocolEntryId: n.protocolEntryId,
    deliberationId: n.deliberationId,
    circularId: n.circularId,
    documentSha256: n.documentSha256,
    documentAttachmentId: fileOf.get(n.id) ?? null,
    originalSha256: n.originalSha256,
    originalAttachmentId: originalOf.get(n.id) ?? null,
    publishedBy: n.publishedBy,
    publishedByName: by,
    cancellation: cancellationOf(n),
  }));
}

function lockYear(tx: TenantTransaction, schoolId: string, year: number) {
  return tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`albo:${schoolId}:${year}`}))`);
}

/** Publishes on the albo and in Amministrazione trasparente: the office and the presidenza. */
export function requirePublisher(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'albo.publish'))
    throw forbidden('albo_publish_required', 'Pubblica la segreteria o la presidenza.');
}

/** Who publishes or answers for publication sees the albo as the office does. */
export function isAlboReader(ctx: SchoolContext): boolean {
  return hasCapability(ctx, 'albo.publish') || hasCapability(ctx, 'albo.cancel');
}

function requireReader(ctx: SchoolContext) {
  if (!isAlboReader(ctx))
    throw forbidden(
      'albo_access_required',
      'L’albo dell’ufficio lo vedono la segreteria e la presidenza.',
    );
}
