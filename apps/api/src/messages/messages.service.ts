import { Injectable } from '@nestjs/common';
import type {
  Conversation,
  ConversationSummary,
  CreatedResponse,
  HandleReport,
  MessageReport,
  MessagingSettings,
  PostMessage,
  ReportMessage,
  StartConversation,
} from '@registro/contracts';
import {
  conversations,
  memberships,
  messageReads,
  messageReports,
  messages,
  schools,
  students,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  checkConversationStart,
  isAdult,
  isoWeekday,
  newId,
  withinMessagingWindow,
} from '@registro/domain';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  classOfStudent,
  clockInItaly,
  hasAnyRole,
  PRESIDENZA_ROLES,
  requireAnyRole,
  STAFF_ROLES,
  teachesClass,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { guardedStudents } from '../common/guardians';
import { familyOf, notify } from '../common/notify';
import type { SchoolContext } from '../school-context/school-context';

/** The author's name as it was when the act was written (SEC-6); older rows: today's name. */
const AUTHOR_NAME = sql<string>`coalesce(${messages.authorName}, ${users.displayName})`;

type Row = typeof conversations.$inferSelect;

/**
 * Messages between one member of staff and a student's family: never between families, only in
 * the hours the school allows, each read receipt kept, a message reportable to the presidenza.
 */
@Injectable()
export class MessagesService {
  constructor(private readonly actions: SchoolActions) {}

  settings(ctx: SchoolContext): Promise<MessagingSettings> {
    return this.actions.read(ctx, async (tx) => {
      const [school] = await tx
        .select({
          weekdays: schools.messagingWeekdays,
          from: schools.messagingFrom,
          to: schools.messagingTo,
        })
        .from(schools);
      if (!school) throw notFound('school_not_found', 'Scuola inesistente.');
      return school;
    });
  }

  updateSettings(ctx: SchoolContext, input: MessagingSettings): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await tx
        .update(schools)
        .set({
          messagingWeekdays: [...new Set(input.weekdays)].sort(),
          messagingFrom: input.from,
          messagingTo: input.to,
        })
        .where(eq(schools.id, ctx.schoolId));
      return {
        result: { id: ctx.schoolId },
        record: { action: 'school.messaging_settings', targetId: ctx.schoolId, details: input },
      };
    });
  }

  start(ctx: SchoolContext, input: StartConversation): Promise<CreatedResponse> {
    const id = newId('conversation');
    return this.actions.write(ctx, async (tx) => {
      await this.requireWindow(tx);
      const staffSide = hasAnyRole(ctx, STAFF_ROLES) && !input.staffId;
      const staffId = staffSide ? ctx.userId : input.staffId;
      if (!staffId) throw badRequest('staff_required', 'Indica a quale docente scrivere.');
      const check = checkConversationStart({
        starter: staffSide ? 'staff' : 'family',
        staffConcerned: await this.staffConcerned(tx, staffId, input.studentId),
        familyConcerned: staffSide
          ? await this.studentExists(tx, input.studentId)
          : await this.familyMember(tx, ctx, input.studentId),
      });
      if (!check.ok)
        throw forbidden(
          check.reason,
          check.reason === 'staff_not_concerned'
            ? 'Si scrive ai docenti della classe dello studente o alla segreteria.'
            : 'Si scrive alla famiglia di uno studente della propria classe.',
        );
      await tx.insert(conversations).values({
        id,
        schoolId: ctx.schoolId,
        studentId: input.studentId,
        staffId,
        subject: input.subject,
        openedBy: ctx.userId,
      });
      const firstId = newId('message');
      await tx.insert(messages).values({
        id: firstId,
        schoolId: ctx.schoolId,
        conversationId: id,
        authorId: ctx.userId,
        body: input.body,
      });
      await this.notifyOthers(tx, ctx, { studentId: input.studentId, staffId }, firstId);
      // The text stays out of the audit log.
      return {
        result: { id },
        record: {
          action: 'conversation.start',
          targetId: id,
          details: { studentId: input.studentId, staffId },
        },
      };
    });
  }

  post(ctx: SchoolContext, conversationId: string, input: PostMessage): Promise<CreatedResponse> {
    const id = newId('message');
    return this.actions.write(ctx, async (tx) => {
      const conversation = await this.readable(tx, ctx, conversationId);
      if (!(await this.participant(tx, ctx, conversation)))
        throw forbidden('not_a_participant', 'Scrivono solo il docente e la famiglia.');
      await this.requireWindow(tx);
      await tx.insert(messages).values({
        id,
        schoolId: ctx.schoolId,
        conversationId,
        authorId: ctx.userId,
        body: input.body,
      });
      await this.notifyOthers(tx, ctx, conversation, id);
      return {
        result: { id },
        record: { action: 'message.post', targetId: id, details: { conversationId } },
      };
    });
  }

  mine(ctx: SchoolContext): Promise<ConversationSummary[]> {
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      const family = new Set<string>();
      if (hasAnyRole(ctx, ['guardian']))
        for (const id of await guardedStudents(tx, ctx.userId, null, 'record', today))
          family.add(id);
      if (hasAnyRole(ctx, ['student'])) {
        const own = await tx.select().from(students).where(eq(students.userId, ctx.userId));
        for (const s of own) if (isAdult(s.birthDate, today)) family.add(s.id);
      }
      const rows = await tx
        .select({ c: conversations, student: students, staffName: users.displayName })
        .from(conversations)
        .innerJoin(students, eq(students.id, conversations.studentId))
        .innerJoin(users, eq(users.id, conversations.staffId))
        .orderBy(desc(conversations.createdAt));
      const own = rows.filter((r) => r.c.staffId === ctx.userId || family.has(r.c.studentId));
      if (own.length === 0) return [];
      const msgs = await tx
        .select({
          id: messages.id,
          conversationId: messages.conversationId,
          authorId: messages.authorId,
          createdAt: messages.createdAt,
        })
        .from(messages)
        .where(
          inArray(
            messages.conversationId,
            own.map((r) => r.c.id),
          ),
        );
      const reads = new Set(
        (
          await tx
            .select({ messageId: messageReads.messageId })
            .from(messageReads)
            .where(eq(messageReads.userId, ctx.userId))
        ).map((r) => r.messageId),
      );
      return own.map((r) => {
        const mine = msgs.filter((m) => m.conversationId === r.c.id);
        const last = mine.reduce(
          (max, m) => (m.createdAt > max ? m.createdAt : max),
          r.c.createdAt,
        );
        return {
          id: r.c.id,
          studentId: r.c.studentId,
          studentName: `${r.student.givenName} ${r.student.familyName}`,
          staffId: r.c.staffId,
          staffName: r.staffName,
          subject: r.c.subject,
          lastMessageAt: last.toISOString(),
          unread: mine.filter((m) => m.authorId !== ctx.userId && !reads.has(m.id)).length,
        };
      });
    });
  }

  get(ctx: SchoolContext, conversationId: string): Promise<Conversation> {
    return this.actions.read(ctx, async (tx) => {
      const conversation = await this.readable(tx, ctx, conversationId);
      const rows = await tx
        .select({ m: messages, authorName: AUTHOR_NAME })
        .from(messages)
        .innerJoin(users, eq(users.id, messages.authorId))
        .where(eq(messages.conversationId, conversationId))
        .orderBy(asc(messages.createdAt));
      const reads = rows.length
        ? await tx
            .select()
            .from(messageReads)
            .where(
              inArray(
                messageReads.messageId,
                rows.map((r) => r.m.id),
              ),
            )
        : [];
      return {
        id: conversation.id,
        studentId: conversation.studentId,
        staffId: conversation.staffId,
        subject: conversation.subject,
        messages: rows.map(({ m, authorName }) => {
          const own = reads.filter((r) => r.messageId === m.id);
          return {
            id: m.id,
            authorId: m.authorId,
            authorName,
            body: m.body,
            sentAt: m.createdAt.toISOString(),
            readAt:
              m.authorId === ctx.userId
                ? m.createdAt.toISOString()
                : (own.find((r) => r.userId === ctx.userId)?.readAt.toISOString() ?? null),
            readBy: own.map((r) => ({ userId: r.userId, readAt: r.readAt.toISOString() })),
          };
        }),
      };
    });
  }

  /** Presa visione of a message: recorded once, by a participant other than the author. */
  markRead(ctx: SchoolContext, messageId: string): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const message = await this.message(tx, messageId);
      const conversation = await this.readable(tx, ctx, message.conversationId);
      if (!(await this.participant(tx, ctx, conversation)) || message.authorId === ctx.userId)
        return {
          result: { id: messageId },
          record: { action: 'message.read_ignored', targetId: messageId },
        };
      await tx
        .insert(messageReads)
        .values({ schoolId: ctx.schoolId, messageId, userId: ctx.userId })
        .onConflictDoNothing();
      return { result: { id: messageId }, record: { action: 'message.read', targetId: messageId } };
    });
  }

  report(ctx: SchoolContext, messageId: string, input: ReportMessage): Promise<CreatedResponse> {
    const id = newId('messageReport');
    return this.actions.write(ctx, async (tx) => {
      const message = await this.message(tx, messageId);
      const conversation = await this.readable(tx, ctx, message.conversationId);
      if (!(await this.participant(tx, ctx, conversation)))
        throw forbidden(
          'not_a_participant',
          'Segnala un messaggio chi partecipa alla conversazione.',
        );
      await tx.insert(messageReports).values({
        id,
        schoolId: ctx.schoolId,
        messageId,
        reportedBy: ctx.userId,
        reason: input.reason,
      });
      return {
        result: { id },
        record: { action: 'message.report', targetId: id, details: { messageId } },
      };
    });
  }

  reports(ctx: SchoolContext): Promise<MessageReport[]> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({ r: messageReports, conversationId: messages.conversationId })
        .from(messageReports)
        .innerJoin(messages, eq(messages.id, messageReports.messageId))
        .orderBy(desc(messageReports.createdAt));
      return rows.map(({ r, conversationId }) => ({
        id: r.id,
        messageId: r.messageId,
        conversationId,
        reportedBy: r.reportedBy,
        reason: r.reason,
        createdAt: r.createdAt.toISOString(),
        handledAt: r.handledAt?.toISOString() ?? null,
        outcome: r.outcome,
      }));
    });
  }

  handle(ctx: SchoolContext, reportId: string, input: HandleReport): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(messageReports).where(eq(messageReports.id, reportId));
      if (!row) throw notFound('message_report_not_found', 'Segnalazione inesistente.');
      if (row.handledAt) throw unprocessable('report_handled', 'Segnalazione già gestita.');
      await tx
        .update(messageReports)
        .set({ handledAt: new Date(), handledBy: ctx.userId, outcome: input.outcome })
        .where(eq(messageReports.id, reportId));
      return {
        result: { id: reportId },
        record: { action: 'message_report.handle', targetId: reportId },
      };
    });
  }

  /**
   * Who may read a conversation: its member of staff, the family (guardians with access, the
   * student of age), and the presidenza once one of its messages has been reported. Anyone else
   * gets the same 404 as for a missing one.
   */
  private async readable(tx: TenantTransaction, ctx: SchoolContext, id: string): Promise<Row> {
    const [row] = await tx.select().from(conversations).where(eq(conversations.id, id));
    if (row && (await this.participant(tx, ctx, row))) return row;
    if (row && hasAnyRole(ctx, PRESIDENZA_ROLES)) {
      const reported = await tx
        .select({ id: messageReports.id })
        .from(messageReports)
        .innerJoin(messages, eq(messages.id, messageReports.messageId))
        .where(eq(messages.conversationId, id))
        .limit(1);
      if (reported.length > 0) return row;
    }
    throw notFound('conversation_not_found', 'Conversazione inesistente.');
  }

  private async participant(tx: TenantTransaction, ctx: SchoolContext, row: Row) {
    if (row.staffId === ctx.userId) return true;
    return this.familyMember(tx, ctx, row.studentId);
  }

  private async familyMember(tx: TenantTransaction, ctx: SchoolContext, studentId: string) {
    const today = todayInItaly();
    if (
      hasAnyRole(ctx, ['guardian']) &&
      (await guardedStudents(tx, ctx.userId, [studentId], 'record', today)).has(studentId)
    )
      return true;
    if (hasAnyRole(ctx, ['student'])) {
      const [s] = await tx
        .select()
        .from(students)
        .where(and(eq(students.id, studentId), eq(students.userId, ctx.userId)));
      if (s && isAdult(s.birthDate, today)) return true;
    }
    return false;
  }

  private async studentExists(tx: TenantTransaction, studentId: string) {
    const [s] = await tx.select().from(students).where(eq(students.id, studentId));
    return Boolean(s);
  }

  /** The administration, or a teacher of the student's class today. */
  private async staffConcerned(tx: TenantTransaction, staffId: string, studentId: string) {
    const today = todayInItaly();
    const roles = await tx
      .select({ role: memberships.role })
      .from(memberships)
      .where(and(eq(memberships.userId, staffId), isNull(memberships.endsOn)));
    if (roles.some((r) => (ADMIN_ROLES as readonly string[]).includes(r.role))) return true;
    const classGroupId = await classOfStudent(tx, studentId, today);
    return classGroupId !== null && (await teachesClass(tx, staffId, classGroupId, today));
  }

  private async requireWindow(tx: TenantTransaction) {
    const [school] = await tx.select().from(schools);
    const now = new Date();
    const window = {
      weekdays: school?.messagingWeekdays ?? [1, 2, 3, 4, 5],
      from: school?.messagingFrom ?? '08:00',
      to: school?.messagingTo ?? '19:00',
    };
    if (!withinMessagingWindow(window, isoWeekday(todayInItaly(now)), clockInItaly(now)))
      throw unprocessable(
        'outside_messaging_hours',
        `Si può scrivere ${window.from}–${window.to} nei giorni stabiliti dalla scuola.`,
      );
  }

  /** The other side hears of a new message: the family, or the member of staff. */
  private async notifyOthers(
    tx: TenantTransaction,
    ctx: SchoolContext,
    conversation: { studentId: string; staffId: string },
    messageId: string,
  ) {
    const family = await familyOf(tx, [conversation.studentId]);
    await notify(tx, ctx.userId, ctx.schoolId, {
      kind: 'message',
      targetId: messageId,
      studentId: conversation.studentId,
      userIds: ctx.userId === conversation.staffId ? family : [conversation.staffId, ...family],
    });
  }

  private async message(tx: TenantTransaction, id: string) {
    const [row] = await tx.select().from(messages).where(eq(messages.id, id));
    if (!row) throw notFound('message_not_found', 'Messaggio inesistente.');
    return row;
  }
}
