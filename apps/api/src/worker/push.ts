import {
  type Database,
  memberships,
  pushSubscriptions,
  type TenantTransaction,
  withTenant,
} from '@registro/db';
import { type Id, isPushServiceEndpoint, type PushDetail, pushNotice } from '@registro/domain';
import { and, eq, gte, isNull, lte, or } from 'drizzle-orm';
import { todayInItaly } from '../common/access';
import { pushDetailOf } from '../school-settings/criteria';
import type { NotificationTransport, OutgoingNotification, SendOutcome } from './deliver';
import type { PushTarget, WebPushSender } from './web-push';

/** A browser of the person still subscribed in the school. */
export interface LiveSubscription extends PushTarget {
  id: string;
}

/** Where the push transport reads the browsers of a person and the school's choice. */
export interface PushSubscriptionStore {
  live(schoolId: string, userId: string): Promise<LiveSubscription[]>;
  /** The push service said the subscription is gone (404/410): it is ended, not deleted. */
  expire(schoolId: string, id: string): Promise<void>;
  /** What a push says on the lock screen, as the school decides (`/school/push-settings`). */
  detail(schoolId: string): Promise<PushDetail>;
}

/** How long a push service keeps a message for a browser that is off: one day. */
export const PUSH_TTL_SECONDS = 24 * 3600;

/** The push services answered with errors for every browser: retried at the next round. */
export class PushServiceError extends Error {
  constructor(readonly status: number) {
    super(`push service answered ${status}`);
    this.name = 'PushServiceError';
  }
}

/**
 * Sends the push channel by Web Push to every browser the person subscribed in the school; other
 * channels go to `fallback`. The message says the kind of news or only that there is news, as
 * the school chose; never the act. Nowhere to send (no browser): the row is skipped, not failed.
 */
export class PushTransport implements NotificationTransport {
  constructor(
    private readonly sender: WebPushSender,
    private readonly store: PushSubscriptionStore,
    private readonly webOrigin: string,
    private readonly allowedHosts: readonly string[],
    private readonly fallback: NotificationTransport,
  ) {}

  async send(n: OutgoingNotification): Promise<SendOutcome> {
    if (n.channel !== 'push') return this.fallback.send(n);
    // The link to choose a password goes by email only, never on a lock screen.
    if (n.kind === 'invitation') return { skipped: 'invitation_by_email_only' };
    // A notice about the account goes to the address of the account, not to a shared browser.
    if (n.kind === 'account_notice') return { skipped: 'account_notice_by_email_only' };
    const detail = await this.store.detail(n.schoolId);
    return this.toBrowsers(n.schoolId, n.userId, {
      ...pushNotice(detail, { kind: n.kind }),
      urgency: n.kind === 'substitution' ? 'high' : 'normal',
    });
  }

  async sendDigest(d: {
    schoolId: string;
    userId: string;
    channel: string;
    items: OutgoingNotification[];
  }): Promise<SendOutcome> {
    if (d.channel !== 'push') return this.fallback.sendDigest?.(d);
    const detail = await this.store.detail(d.schoolId);
    return this.toBrowsers(d.schoolId, d.userId, {
      ...pushNotice(detail, { count: d.items.length }),
      urgency: 'normal',
    });
  }

  private async toBrowsers(
    schoolId: string,
    userId: string,
    notice: { title: string; body: string; urgency: 'normal' | 'high' },
  ): Promise<SendOutcome> {
    const browsers = (await this.store.live(schoolId, userId)).filter((s) =>
      isPushServiceEndpoint(s.endpoint, this.allowedHosts),
    );
    // Only what the service worker shows (public/sw.js): no id, no name, no content.
    const payload = JSON.stringify({ title: notice.title, body: notice.body, url: this.webOrigin });
    let delivered = 0;
    let lastError: number | null = null;
    for (const browser of browsers) {
      let status: number;
      try {
        ({ status } = await this.sender.send(browser, payload, {
          ttlSeconds: PUSH_TTL_SECONDS,
          urgency: notice.urgency,
        }));
      } catch {
        // A network error or a timeout: like a 5xx, tried again at the next round.
        lastError = 0;
        continue;
      }
      if (status >= 200 && status < 300) delivered++;
      else if (status === 404 || status === 410) await this.store.expire(schoolId, browser.id);
      else lastError = status;
    }
    if (delivered > 0) return;
    if (lastError !== null) throw new PushServiceError(lastError);
    return { skipped: 'no_push_subscription' };
  }
}

/**
 * Whether the person still has a membership in force in the school today (the same rule as
 * `SchoolContextGuard`): who has none does not sign in there any more, nor gets its pushes.
 */
async function inForce(tx: TenantTransaction, userId: string, today: string): Promise<boolean> {
  const [m] = await tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, userId),
        or(isNull(memberships.startsOn), lte(memberships.startsOn, today)),
        or(isNull(memberships.endsOn), gte(memberships.endsOn, today)),
      ),
    )
    .limit(1);
  return Boolean(m);
}

/**
 * The store over the database: each read in the school's own transaction, under RLS. The
 * browsers of a person whose last membership in the school ended are revoked (`access_ended`,
 * SEC-20) at the first push that would have reached them, and get nothing.
 */
export function tenantPushStore(db: Database): PushSubscriptionStore {
  const tenant = <T>(schoolId: string, work: (tx: TenantTransaction) => Promise<T>) =>
    withTenant(db, schoolId as Id<'school'>, work);
  return {
    live: (schoolId, userId) =>
      tenant(schoolId, async (tx) => {
        const live = and(eq(pushSubscriptions.userId, userId), isNull(pushSubscriptions.revokedAt));
        if (!(await inForce(tx, userId, todayInItaly()))) {
          await tx
            .update(pushSubscriptions)
            .set({ revokedAt: new Date(), revokedReason: 'access_ended' })
            .where(live);
          return [];
        }
        return tx
          .select({
            id: pushSubscriptions.id,
            endpoint: pushSubscriptions.endpoint,
            p256dh: pushSubscriptions.p256dh,
            auth: pushSubscriptions.auth,
          })
          .from(pushSubscriptions)
          .where(live);
      }),
    expire: async (schoolId, id) => {
      await tenant(schoolId, (tx) =>
        tx
          .update(pushSubscriptions)
          .set({ revokedAt: new Date(), revokedReason: 'expired' })
          .where(and(eq(pushSubscriptions.id, id), isNull(pushSubscriptions.revokedAt))),
      );
    },
    detail: (schoolId) => tenant(schoolId, (tx) => pushDetailOf(tx)),
  };
}
