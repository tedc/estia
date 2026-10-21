import { Injectable } from '@nestjs/common';
import type {
  Audience,
  CancelRequest,
  Communication,
  CreatedResponse,
  PublishCommunication,
  PublishedCommunication,
  ReadReceipt,
  Receipts,
} from '@registro/contracts';
import {
  classEvents,
  communicationRecipients,
  communications,
  enrollments,
  memberships,
  students,
  type TenantTransaction,
  teachings,
  users,
} from '@registro/db';
import { mayPublish, newId, receiptSummary } from '@registro/domain';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, or } from 'drizzle-orm';
import { hasAnyRole, isAdmin, STAFF_ROLES, teachesClass, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { communicationGuardians } from '../common/guardians';
import { notify } from '../common/notify';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

const PUBLISH_REFUSALS = {
  admin_required: 'Le circolari a tutta la scuola le pubblica la presidenza o la segreteria.',
  class_teacher_required: 'Solo i docenti della classe possono scriverle.',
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
      const decision = mayPublish(audience.scope, {
        isAdmin: isAdmin(ctx),
        isStaff: hasAnyRole(ctx, STAFF_ROLES),
        teachesClass:
          audience.scope === 'class' &&
          hasAnyRole(ctx, ['teacher', 'class_coordinator']) &&
          (await teachesClass(tx, ctx.userId, audience.classGroupId, today)),
      });
      if (!decision.ok) throw forbidden(decision.reason, PUBLISH_REFUSALS[decision.reason]);

      const recipientIds = await this.resolve(tx, audience, today);
      if (recipientIds.length === 0)
        throw unprocessable('no_recipients', 'Nessuna persona corrisponde ai destinatari scelti.');

      const { scope, ...selection } = audience;
      await tx.insert(communications).values({
        id,
        schoolId: ctx.schoolId,
        authorId: ctx.userId,
        scope,
        classGroupId: audience.scope === 'class' ? audience.classGroupId : null,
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
          author: users.displayName,
          readAt: communicationRecipients.readAt,
        })
        .from(communicationRecipients)
        .innerJoin(communications, eq(communications.id, communicationRecipients.communicationId))
        .innerJoin(users, eq(users.id, communications.authorId))
        .where(eq(communicationRecipients.userId, ctx.userId))
        .orderBy(desc(communications.createdAt));
      return rows.map((r) => toCommunication(r.c, r.author, r.readAt));
    });
  }

  get(ctx: SchoolContext, id: string): Promise<Communication> {
    return this.actions.read(ctx, async (tx) => {
      const { row, author, receipt } = await this.visible(tx, ctx, id);
      return toCommunication(row, author, receipt?.readAt ?? null);
    });
  }

  /** Presa visione: recorded once; asking again returns the first time. */
  async markRead(ctx: SchoolContext, id: string): Promise<ReadReceipt> {
    const existing = await this.actions.read(ctx, (tx) => this.receiptOf(tx, ctx, id));
    if (existing.readAt) return { readAt: existing.readAt.toISOString() };
    return this.actions.write(ctx, async (tx) => {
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
      if (!row) throw notFound('communication_not_found', 'Comunicazione inesistente.');
      if (!isAdmin(ctx) && row.authorId !== ctx.userId)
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
      recipients.sort(
        (a, b) =>
          Number(a.readAt !== null) - Number(b.readAt !== null) ||
          a.displayName.localeCompare(b.displayName, 'it'),
      );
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
        ...receiptSummary(recipients),
        recipients: recipients.map((r) => ({ ...r, readAt: r.readAt?.toISOString() ?? null })),
        readInClass,
      };
    });
  }

  withdraw(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(communications).where(eq(communications.id, id));
      if (!row) throw notFound('communication_not_found', 'Comunicazione inesistente.');
      if (!isAdmin(ctx) && row.authorId !== ctx.userId)
        throw forbidden(
          'not_your_communication',
          'Può ritirare la comunicazione solo chi l’ha scritta o la presidenza.',
        );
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

  /** The people an audience means today, without duplicates. */
  private async resolve(tx: TenantTransaction, audience: Audience, today: string) {
    const ids = new Set<string>();
    const activeMember = and(
      or(isNull(memberships.startsOn), lte(memberships.startsOn, today)),
      or(isNull(memberships.endsOn), gte(memberships.endsOn, today)),
    );
    if (audience.scope === 'school') {
      const rows = await tx
        .select({ userId: memberships.userId, role: memberships.role })
        .from(memberships)
        .where(and(inArray(memberships.role, audience.roles), activeMember));
      // A guardian receives as a guardian only through a guardianship that allows it.
      const eligible = audience.roles.includes('guardian')
        ? new Set(await communicationGuardians(tx, null, today))
        : new Set<string>();
      for (const r of rows) if (r.role !== 'guardian' || eligible.has(r.userId)) ids.add(r.userId);
    } else if (audience.scope === 'people') {
      const wanted = [...new Set(audience.userIds)];
      const rows = await tx
        .select({ userId: memberships.userId })
        .from(memberships)
        .where(and(inArray(memberships.userId, wanted), activeMember));
      for (const r of rows) ids.add(r.userId);
      if (ids.size !== wanted.length)
        throw badRequest('unknown_recipient', 'Ogni destinatario deve far parte della scuola.');
    } else {
      const enrolled = and(
        eq(enrollments.classGroupId, audience.classGroupId),
        lte(enrollments.startsOn, today),
        or(isNull(enrollments.endsOn), gte(enrollments.endsOn, today)),
      );
      if (audience.include.includes('teachers')) {
        const rows = await tx
          .select({ userId: teachings.teacherId })
          .from(teachings)
          .where(
            and(
              eq(teachings.classGroupId, audience.classGroupId),
              or(isNull(teachings.startsOn), lte(teachings.startsOn, today)),
              or(isNull(teachings.endsOn), gte(teachings.endsOn, today)),
            ),
          );
        for (const r of rows) ids.add(r.userId);
      }
      if (audience.include.includes('guardians')) {
        const rows = await tx
          .select({ studentId: enrollments.studentId })
          .from(enrollments)
          .where(enrolled);
        for (const userId of await communicationGuardians(
          tx,
          rows.map((r) => r.studentId),
          today,
        ))
          ids.add(userId);
      }
      if (audience.include.includes('students')) {
        const rows = await tx
          .select({ userId: students.userId })
          .from(students)
          .innerJoin(enrollments, eq(enrollments.studentId, students.id))
          .where(and(enrolled, isNotNull(students.userId)));
        for (const r of rows) if (r.userId) ids.add(r.userId);
      }
    }
    return [...ids];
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
      .select({ row: communications, author: users.displayName })
      .from(communications)
      .innerJoin(users, eq(users.id, communications.authorId))
      .where(eq(communications.id, id));
    // Not a recipient, author or admin: the same 404 as a missing one, to reveal nothing.
    if (!found) throw notFound('communication_not_found', 'Comunicazione inesistente.');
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

function toCommunication(
  row: typeof communications.$inferSelect,
  authorName: string,
  readAt: Date | null,
): Communication {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    authorId: row.authorId,
    authorName,
    scope: row.scope,
    classGroupId: row.classGroupId,
    publishedAt: row.createdAt.toISOString(),
    readAt: readAt?.toISOString() ?? null,
    consentFormId: row.consentFormId,
    cancellation: cancellationOf(row),
  };
}
