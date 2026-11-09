import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CircularSheet,
  CreatedResponse,
  PaperAdhesionsRequest,
  PaperAdhesionsResult,
  PaperReadsRequest,
  PaperReadsResult,
} from '@registro/contracts';
import {
  communicationAdhesions,
  communicationPaperReads,
  communicationRecipients,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  checkPaperAdhesion,
  checkPaperRead,
  circularSheetLayout,
  newId,
  type PaperReadRefusal,
  type PaperRecordRefusal,
} from '@registro/domain';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { hasCapability } from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancelStandingPaperRecord, requirePaperRecord } from '../common/paper-records';
import type { SchoolContext } from '../school-context/school-context';
import { circularPaperPolicyOf } from '../school-settings/criteria';
import { paperReadsOf, standingPaperReads } from './circular-paper';
import { managedCommunication } from './circulars.service';

const PAPER_READ_REFUSALS: Record<PaperReadRefusal | PaperRecordRefusal, string> = {
  paper_not_used:
    'La scuola prende la presa visione delle circolari solo nel registro: il foglio non serve.',
  not_a_circular: 'Solo le circolari numerate hanno il foglio firme.',
  communication_withdrawn: 'La comunicazione è stata ritirata.',
  already_read: 'Ha già preso visione nel registro: non firma il foglio.',
  already_marked: 'È già segnato «firmato sul foglio»: annulla prima la registrazione sbagliata.',
};

const PAPER_ADHESION_REFUSALS = {
  paper_not_used: 'La scuola raccoglie le adesioni solo nel registro: il foglio non serve.',
  not_a_circular: 'Solo le circolari numerate hanno il foglio delle adesioni.',
  communication_withdrawn: 'La comunicazione è stata ritirata.',
  no_adhesion_requested: 'Questa circolare non chiede un’adesione.',
  choice_not_allowed: 'Questa risposta non è prevista per questa adesione.',
} as const;

/** The refusals of one recipient that leave them as they are instead of failing the batch. */
const SKIPPED: readonly string[] = ['already_read', 'already_marked'];

/**
 * Circulars between paper and register (HYB-3): the office records who signed the paper sheet
 * of a circular («firmato sul foglio», cancelled with a reason, never deleted) and the adhesions
 * collected on it (added like the register's, never edited), and prints the sheet with the
 * columns the school's choice asks for.
 */
@Injectable()
export class CircularPaperService {
  constructor(private readonly actions: SchoolActions) {}

  /** «Firmato sul foglio» for one or more recipients; who already acknowledged is left as is. */
  markRead(ctx: SchoolContext, id: string, input: PaperReadsRequest): Promise<PaperReadsResult> {
    return this.actions.write(ctx, async (tx) => {
      const row = await managedCommunication(tx, ctx, id);
      const policy = await circularPaperPolicyOf(tx);
      const recipients = await recipientsAmong(tx, id, input.userIds);
      const paperOf = await standingPaperReads(tx, id, input.userIds);
      const recorded: string[] = [];
      const skipped: PaperReadsResult['skipped'] = [];
      for (const userId of input.userIds) {
        const check = checkPaperRead(policy.acknowledgement, {
          circular: row.number !== null,
          withdrawn: row.cancelledAt !== null,
          readInRegister: recipients.get(userId)?.readAt != null,
          marked: paperOf(userId) !== null,
        });
        if (!check.ok && SKIPPED.includes(check.reason)) {
          skipped.push({ userId, reason: check.reason });
          continue;
        }
        requirePaperRecord(check, PAPER_READ_REFUSALS);
        recorded.push(userId);
      }
      // A second standing record is refused by a unique index too (409).
      if (recorded.length > 0)
        await tx.insert(communicationPaperReads).values(
          recorded.map((userId) => ({
            id: newId('communicationPaperRead'),
            schoolId: ctx.schoolId,
            communicationId: id,
            userId,
            recordedBy: ctx.userId,
          })),
        );
      return {
        result: { recorded, skipped },
        record: {
          action: 'communication.paper_read',
          targetId: id,
          details: { userIds: recorded, skipped: skipped.length },
        },
      };
    });
  }

  /** The record was wrong: cancelled with a reason, never deleted. */
  cancelRead(
    ctx: SchoolContext,
    id: string,
    userId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await managedCommunication(tx, ctx, id);
      const recordId = await cancelStandingPaperRecord(
        tx,
        ctx,
        paperReadsOf(id),
        userId,
        input.reason,
        {
          code: 'paper_read_not_found',
          message: 'Questa persona non è segnata «firmato sul foglio».',
        },
      );
      return {
        result: { id: recordId },
        record: {
          action: 'communication.paper_read_cancel',
          targetId: id,
          details: { paperReadId: recordId, userId, reason: input.reason },
        },
      };
    });
  }

  /**
   * Adhesions collected on the paper sheet: added, never edited, the latest of each person
   * counts. Who strikes is reserved: for a strike, only who manages the personnel records them.
   */
  recordAdhesions(
    ctx: SchoolContext,
    id: string,
    input: PaperAdhesionsRequest,
  ): Promise<PaperAdhesionsResult> {
    return this.actions.write(ctx, async (tx) => {
      const row = await managedCommunication(tx, ctx, id);
      if (row.adhesionKind === 'strike' && !hasCapability(ctx, 'staff.admin'))
        throw forbidden(
          'staff_admin_required',
          'Le adesioni allo sciopero le registrano la presidenza, il DSGA e l’ufficio del personale.',
        );
      const policy = await circularPaperPolicyOf(tx);
      await recipientsAmong(
        tx,
        id,
        input.answers.map((a) => a.userId),
      );
      for (const answer of input.answers) {
        const check = checkPaperAdhesion(
          policy.adhesion,
          {
            circular: row.number !== null,
            withdrawn: row.cancelledAt !== null,
            kind: row.adhesionKind,
          },
          answer.choice,
        );
        if (!check.ok) throw unprocessable(check.reason, PAPER_ADHESION_REFUSALS[check.reason]);
      }
      const answeredAt = new Date();
      await tx.insert(communicationAdhesions).values(
        input.answers.map((a) => ({
          id: newId('communicationAdhesion'),
          schoolId: ctx.schoolId,
          communicationId: id,
          userId: a.userId,
          choice: a.choice,
          recordedBy: ctx.userId,
          createdAt: answeredAt,
        })),
      );
      return {
        result: { recorded: input.answers.length },
        record: {
          action: 'communication.paper_adhesion',
          targetId: id,
          details: { answers: input.answers },
        },
      };
    });
  }

  /** The printable sheet of a circular, with the columns the school's choice asks for. */
  sheet(ctx: SchoolContext, id: string): Promise<CircularSheet> {
    return this.actions.read(ctx, async (tx) => {
      const row = await managedCommunication(tx, ctx, id);
      if (row.number === null)
        throw unprocessable('not_a_circular', PAPER_READ_REFUSALS.not_a_circular);
      const layout = circularSheetLayout(row.adhesionKind, await circularPaperPolicyOf(tx));
      const recipients = await tx
        .select({
          userId: communicationRecipients.userId,
          displayName: users.displayName,
          readAt: communicationRecipients.readAt,
        })
        .from(communicationRecipients)
        .innerJoin(users, eq(users.id, communicationRecipients.userId))
        .where(eq(communicationRecipients.communicationId, id));
      recipients.sort((a, b) => a.displayName.localeCompare(b.displayName, 'it'));
      const paperOf = await standingPaperReads(
        tx,
        id,
        recipients.map((r) => r.userId),
      );
      const answered = row.adhesionKind
        ? await tx
            .select({ userId: communicationAdhesions.userId })
            .from(communicationAdhesions)
            .where(
              and(
                eq(communicationAdhesions.communicationId, id),
                isNull(communicationAdhesions.recordedBy),
              ),
            )
        : [];
      const inRegister = new Set(answered.map((a) => a.userId));
      return {
        id: row.id,
        number: row.number,
        title: row.title,
        body: row.body,
        publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
        ackDueOn: row.ackDueOn,
        adhesion: row.adhesionKind ? { kind: row.adhesionKind, dueOn: row.adhesionDueOn } : null,
        ...layout,
        rows: recipients.map((r) => ({
          userId: r.userId,
          displayName: r.displayName,
          readAt: r.readAt?.toISOString() ?? null,
          paperAt: paperOf(r.userId)?.recordedAt ?? null,
          answeredInRegister: inRegister.has(r.userId),
        })),
      };
    });
  }
}

/** The recipients among these people, with their reading; anyone else: 404 for the batch. */
async function recipientsAmong(
  tx: TenantTransaction,
  communicationId: string,
  userIds: readonly string[],
) {
  const rows = await tx
    .select({ userId: communicationRecipients.userId, readAt: communicationRecipients.readAt })
    .from(communicationRecipients)
    .where(
      and(
        eq(communicationRecipients.communicationId, communicationId),
        inArray(communicationRecipients.userId, [...userIds]),
      ),
    );
  if (rows.length !== new Set(userIds).size)
    throw notFound('recipient_not_found', 'Tra le persone scelte c’è chi non è un destinatario.');
  return new Map(rows.map((r) => [r.userId, r]));
}
