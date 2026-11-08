import { Injectable } from '@nestjs/common';
import type { CreatedResponse, Notification, NotificationPreference } from '@registro/contracts';
import { notificationOutbox, notificationPreferences } from '@registro/db';
import { preferenceMatrix } from '@registro/domain';
import { desc, eq } from 'drizzle-orm';
import { SchoolActions } from '../common/actions';
import { schoolNotificationDefaultsOf } from '../common/notify';
import type { SchoolContext } from '../school-context/school-context';

/**
 * What a person wants to be told and how: preferences per kind and channel, and the queue of
 * their notifications (delivered by a worker, docs/gaps.md). Each person sees only their own.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly actions: SchoolActions) {}

  preferences(ctx: SchoolContext): Promise<NotificationPreference[]> {
    return this.actions.read(ctx, async (tx) =>
      preferenceMatrix(
        await tx
          .select()
          .from(notificationPreferences)
          .where(eq(notificationPreferences.userId, ctx.userId)),
        await schoolNotificationDefaultsOf(tx),
      ),
    );
  }

  setPreference(ctx: SchoolContext, input: NotificationPreference): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      await tx
        .insert(notificationPreferences)
        .values({ schoolId: ctx.schoolId, userId: ctx.userId, ...input })
        .onConflictDoUpdate({
          target: [
            notificationPreferences.schoolId,
            notificationPreferences.userId,
            notificationPreferences.kind,
            notificationPreferences.channel,
          ],
          set: { mode: input.mode, updatedAt: new Date() },
        });
      return {
        result: { id: ctx.userId },
        record: { action: 'notification.preference', targetId: ctx.userId, details: input },
      };
    });
  }

  mine(ctx: SchoolContext): Promise<Notification[]> {
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(notificationOutbox)
        .where(eq(notificationOutbox.userId, ctx.userId))
        .orderBy(desc(notificationOutbox.createdAt))
        .limit(200);
      return rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        channel: r.channel,
        targetId: r.targetId,
        studentId: r.studentId,
        mode: r.mode,
        digestOn: r.digestOn,
        scheduledFor: r.scheduledFor?.toISOString() ?? null,
        status: r.status as Notification['status'],
        createdAt: r.createdAt.toISOString(),
      }));
    });
  }
}
