import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_KINDS,
  type NotificationChannel,
  type NotificationKind,
  type NotificationMode,
  type PushDetail,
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
 * whoever is invited, by email, at once; so does a notice about the person's own account.
 */
export const ACCOUNT_NOTIFICATION_KINDS: readonly NotificationKind[] = [
  'invitation',
  'account_notice',
];
export const CHOOSABLE_NOTIFICATION_KINDS: readonly NotificationKind[] = NOTIFICATION_KINDS.filter(
  (kind) => !ACCOUNT_NOTIFICATION_KINDS.includes(kind),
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

/**
 * One line for each kind of news: the subject of an email, the text of a push. It says the kind
 * only, never the act (no grade, no name, no text).
 */
export const NOTIFICATION_HEADLINES: Record<NotificationKind, string> = {
  grade: 'Un nuovo voto sul registro',
  absence: 'Un’assenza o un ritardo sul registro',
  note: 'Una nota sul registro',
  communication: 'Una nuova comunicazione della scuola',
  meeting: 'Un aggiornamento sui colloqui',
  consent_request: 'Un modulo da compilare',
  message: 'Un nuovo messaggio',
  payment: 'Un avviso di pagamento',
  invitation: 'Il tuo accesso al registro',
  appointment: 'Una nomina da accettare',
  substitution: 'Una supplenza da fare',
  staff_request: 'Una domanda allo sportello del personale',
  staff_certificate: 'Un certificato della segreteria del personale',
  plan_to_sign: 'Un documento da firmare',
  plan_deadline: 'Una scadenza di un piano in arrivo',
  account_notice: 'Un avviso sul tuo account del registro',
  sign_in_lockout: 'Troppi tentativi di accesso con la password',
  mad_limit: 'Il modulo delle messe a disposizione ha raggiunto un limite',
};

/** The line when the school wants nothing but «there is news» on the lock screen. */
export const GENERIC_HEADLINE = 'C’è una novità per te sul registro';

/** The register's starting point: a push says the kind of news, as the email subject does. */
export const DEFAULT_PUSH_DETAIL: PushDetail = 'kind';

/**
 * What a push shows, with the school's `detail`: one notification, or the day's digest of `count`
 * of them. A kind this code does not know reads as plain news.
 */
export function pushNotice(
  detail: PushDetail,
  news: { kind: string } | { count: number },
): { title: string; body: string } {
  if ('count' in news)
    return {
      title: 'Registro',
      body:
        news.count === 1
          ? 'Oggi c’è una novità per te'
          : `Oggi ci sono ${news.count} novità per te`,
    };
  const headline = NOTIFICATION_HEADLINES[news.kind as NotificationKind];
  return { title: 'Registro', body: detail === 'kind' && headline ? headline : GENERIC_HEADLINE };
}

/**
 * The push services of the browsers (Chrome and Edge, Firefox, Safari, old Edge): the
 * deployment's starting list (`PUSH_SERVICE_HOSTS`). The worker posts only to these: whoever
 * signs in could send any address as a subscription, and the worker must not call into a
 * network for them.
 */
export const DEFAULT_PUSH_SERVICE_HOSTS: readonly string[] = [
  'fcm.googleapis.com',
  'push.services.mozilla.com',
  'push.apple.com',
  'notify.windows.com',
];

/** Whether an endpoint is `https://` on one of `hosts` (or a subdomain), port 443, no user. */
export function isPushServiceEndpoint(endpoint: string, hosts: readonly string[]): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return false;
  if (url.port !== '' && url.port !== '443') return false;
  const host = url.hostname.toLowerCase();
  return hosts.some((h) => host === h.toLowerCase() || host.endsWith(`.${h.toLowerCase()}`));
}
