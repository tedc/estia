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

/**
 * The register's own starting point, when neither the person nor the school chose: push at once,
 * email in the daily digest. The school changes it (`school_notification_defaults`, CONF-3).
 */
export const DEFAULT_NOTIFICATION_MODES: Record<NotificationChannel, NotificationMode> = {
  push: 'immediate',
  email: 'digest',
};

/**
 * Kinds that cannot wait for the evening digest: a substitution is often for the same morning.
 * The school and the person can still change it.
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

/** The mode the register suggests for a kind and channel, before any choice of the school. */
export function registerDefaultMode(
  kind: NotificationKind,
  channel: NotificationChannel,
): NotificationMode {
  return (KIND_DEFAULT_MODES[kind] ?? DEFAULT_NOTIFICATION_MODES)[channel];
}

/**
 * The mode that applies: the person's choice, else the school's (`schoolDefaults`, a row for each
 * kind and channel the school decided), else the register's suggestion.
 */
export function effectiveMode(
  preferences: readonly NotificationPreference[],
  kind: NotificationKind,
  channel: NotificationChannel,
  schoolDefaults: readonly NotificationPreference[] = [],
): NotificationMode {
  const chosen = (list: readonly NotificationPreference[]) =>
    list.find((p) => p.kind === kind && p.channel === channel)?.mode;
  return chosen(preferences) ?? chosen(schoolDefaults) ?? registerDefaultMode(kind, channel);
}

/**
 * The kinds a person or the school may choose for. An invitation is not a choice: it goes to
 * whoever is invited, by email, at once.
 */
export const CHOOSABLE_NOTIFICATION_KINDS: readonly NotificationKind[] = NOTIFICATION_KINDS.filter(
  (kind) => kind !== 'invitation',
);

/** Every kind × channel with the mode that applies (the person's, else the school's). */
export function preferenceMatrix(
  preferences: readonly NotificationPreference[],
  schoolDefaults: readonly NotificationPreference[] = [],
): NotificationPreference[] {
  return CHOOSABLE_NOTIFICATION_KINDS.flatMap((kind) =>
    NOTIFICATION_CHANNELS.map((channel) => ({
      kind,
      channel,
      mode: effectiveMode(preferences, kind, channel, schoolDefaults),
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
