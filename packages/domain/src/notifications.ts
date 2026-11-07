import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_KINDS,
  type NotificationChannel,
  type NotificationKind,
  type NotificationMode,
} from './vocabulary';

/**
 * Notifications: what to tell whom, on which channel, now or in the daily digest. The API only
 * queues them (an outbox in the same transaction as the act); a worker will deliver them.
 */

/** Without a choice of the person: push at once, email in the daily digest. */
export const DEFAULT_NOTIFICATION_MODES: Record<NotificationChannel, NotificationMode> = {
  push: 'immediate',
  email: 'digest',
};

/**
 * Kinds that cannot wait for the evening digest: a substitution is often for the same morning.
 * The person can still change it.
 */
export const KIND_DEFAULT_MODES: Partial<
  Record<NotificationKind, Record<NotificationChannel, NotificationMode>>
> = {
  substitution: { push: 'immediate', email: 'immediate' },
};

export interface NotificationPreference {
  kind: NotificationKind;
  channel: NotificationChannel;
  mode: NotificationMode;
}

export function effectiveMode(
  preferences: readonly NotificationPreference[],
  kind: NotificationKind,
  channel: NotificationChannel,
  defaults?: Record<NotificationChannel, NotificationMode>,
): NotificationMode {
  return (
    preferences.find((p) => p.kind === kind && p.channel === channel)?.mode ??
    (defaults ?? KIND_DEFAULT_MODES[kind] ?? DEFAULT_NOTIFICATION_MODES)[channel]
  );
}

/** Every kind × channel with the mode that applies. */
export function preferenceMatrix(
  preferences: readonly NotificationPreference[],
  defaults?: Record<NotificationChannel, NotificationMode>,
): NotificationPreference[] {
  // An invitation is not a choice: it goes to whoever is invited, by email, at once.
  return NOTIFICATION_KINDS.filter((kind) => kind !== 'invitation').flatMap((kind) =>
    NOTIFICATION_CHANNELS.map((channel) => ({
      kind,
      channel,
      mode: effectiveMode(preferences, kind, channel, defaults),
    })),
  );
}

/**
 * The day of the digest a notification goes in: today if the digest time (`HH:MM`, local) has not
 * passed yet, otherwise tomorrow.
 */
export function digestDate(localDate: string, localClock: string, digestTime: string): string {
  if (localClock < digestTime) return localDate;
  return new Date(Date.parse(`${localDate}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}
