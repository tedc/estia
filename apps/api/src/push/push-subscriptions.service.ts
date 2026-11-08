import { Inject, Injectable } from '@nestjs/common';
import type {
  CreatedResponse,
  PushSubscriptions,
  RemovePushSubscription,
  SavePushSubscription,
} from '@registro/contracts';
import { pushSubscriptions } from '@registro/db';
import { isPushServiceEndpoint, newId } from '@registro/domain';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { SchoolActions } from '../common/actions';
import { badRequest } from '../common/api-errors';
import { APP_CONFIG } from '../common/tokens';
import type { AppConfig } from '../config';
import type { SchoolContext } from '../school-context/school-context';

/**
 * The browsers where a person gets the school's push notifications (NOT-3). Each person sees and
 * ends only their own; a browser that another person subscribes stops getting the first one's.
 * The endpoint and the keys never go into audit_log.
 */
@Injectable()
export class PushSubscriptionsService {
  constructor(
    private readonly actions: SchoolActions,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  mine(ctx: SchoolContext): Promise<PushSubscriptions> {
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({
          id: pushSubscriptions.id,
          endpoint: pushSubscriptions.endpoint,
          createdAt: pushSubscriptions.createdAt,
        })
        .from(pushSubscriptions)
        .where(and(eq(pushSubscriptions.userId, ctx.userId), isNull(pushSubscriptions.revokedAt)))
        .orderBy(asc(pushSubscriptions.createdAt));
      return {
        publicKey: this.config.VAPID_PUBLIC_KEY ?? null,
        subscriptions: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
      };
    });
  }

  save(ctx: SchoolContext, input: SavePushSubscription): Promise<CreatedResponse> {
    if (!this.config.VAPID_PUBLIC_KEY)
      throw badRequest(
        'push_not_configured',
        'Le notifiche push non sono attive su questo registro: chiedi alla segreteria.',
      );
    if (!isPushServiceEndpoint(input.endpoint, this.config.PUSH_SERVICE_HOSTS))
      throw badRequest(
        'push_endpoint_not_allowed',
        'Questo browser usa un servizio di notifiche che il registro non conosce.',
      );
    return this.actions.write(ctx, async (tx) => {
      const [live] = await tx
        .select()
        .from(pushSubscriptions)
        .where(
          and(eq(pushSubscriptions.endpoint, input.endpoint), isNull(pushSubscriptions.revokedAt)),
        )
        .for('update');
      // The same browser again, with the same keys: nothing changes.
      if (
        live?.userId === ctx.userId &&
        live.p256dh === input.keys.p256dh &&
        live.auth === input.keys.auth
      )
        return {
          result: { id: live.id },
          record: { action: 'push.subscription_kept', targetId: live.id, details: {} },
        };
      if (live)
        await tx
          .update(pushSubscriptions)
          .set({
            revokedAt: new Date(),
            revokedReason: live.userId === ctx.userId ? 'user' : 'replaced',
          })
          .where(eq(pushSubscriptions.id, live.id));
      const id = newId('pushSubscription');
      await tx.insert(pushSubscriptions).values({
        id,
        schoolId: ctx.schoolId,
        userId: ctx.userId,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
      });
      return {
        result: { id },
        record: {
          action: 'push.subscribe',
          targetId: id,
          details: live ? { replaced: live.id } : {},
        },
      };
    });
  }

  remove(ctx: SchoolContext, input: RemovePushSubscription): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const ended = await tx
        .update(pushSubscriptions)
        .set({ revokedAt: new Date(), revokedReason: 'user' })
        .where(
          and(
            eq(pushSubscriptions.userId, ctx.userId),
            eq(pushSubscriptions.endpoint, input.endpoint),
            isNull(pushSubscriptions.revokedAt),
          ),
        )
        .returning({ id: pushSubscriptions.id });
      return {
        result: { id: ended[0]?.id ?? ctx.userId },
        record: {
          action: 'push.unsubscribe',
          targetId: ended[0]?.id ?? ctx.userId,
          details: { ended: ended.length },
        },
      };
    });
  }
}
