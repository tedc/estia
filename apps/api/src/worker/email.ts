import { NOTIFICATION_HEADLINES, type NotificationKind } from '@registro/domain';
import type { NotificationTransport, OutgoingNotification, SendOutcome } from './deliver';
import { type MailMessage, type SmtpOptions, sendMail } from './smtp';

/** What a message says by kind: never the act itself (no grade, no name, no text). */
const SUBJECTS: Record<NotificationKind, string> = NOTIFICATION_HEADLINES;

/** The e-mail of one notification: a pointer to the registro, the details stay behind the login. */
export function notificationMail(
  n: Pick<OutgoingNotification, 'kind' | 'link'>,
  webOrigin: string,
): Omit<MailMessage, 'to'> {
  if (n.kind === 'invitation')
    return {
      subject: SUBJECTS.invitation,
      text: [
        'Ciao,',
        '',
        'ecco il collegamento per scegliere la tua password del registro elettronico (serve',
        'anche per attivare il secondo fattore; vale tre giorni e si usa una volta sola):',
        '',
        n.link ?? webOrigin,
        '',
        'Se non aspettavi questo messaggio, ignoralo.',
      ].join('\n'),
    };
  if (n.kind === 'account_notice')
    return {
      subject: SUBJECTS.account_notice,
      text: [
        'Ciao,',
        '',
        'una scuola ha cambiato qualcosa nel tuo account del registro elettronico: ti ha',
        'aggiunto con un ruolo, oppure ha registrato il tuo codice fiscale per l’accesso con',
        'SPID o CIE. Trovi le scuole e i ruoli nel registro, dopo l’accesso:',
        '',
        webOrigin,
        '',
        'Se non te lo aspettavi, chiama la segreteria della scuola.',
      ].join('\n'),
    };
  return {
    subject: SUBJECTS[n.kind as NotificationKind] ?? 'Una novità sul registro',
    text: [
      'C’è una novità per te sul registro elettronico.',
      'Per leggerla accedi al registro:',
      '',
      webOrigin,
      '',
      'Le preferenze delle notifiche si cambiano dal tuo profilo.',
    ].join('\n'),
  };
}

/**
 * Sends the email channel by SMTP (a provider with servers in the EU: docs/decisions.md); other
 * channels go to `fallback` (push, `PushTransport`, NOT-3). The address is read at delivery.
 */
export class EmailTransport implements NotificationTransport {
  constructor(
    private readonly smtp: SmtpOptions,
    private readonly addressOf: (userId: string) => Promise<string | null>,
    private readonly webOrigin: string,
    private readonly fallback: NotificationTransport,
  ) {}

  async send(n: OutgoingNotification): Promise<SendOutcome> {
    if (n.channel !== 'email') return this.fallback.send(n);
    await sendMail(this.smtp, {
      to: await this.address(n.userId),
      ...notificationMail(n, this.webOrigin),
    });
  }

  async sendDigest(d: {
    schoolId: string;
    userId: string;
    channel: string;
    items: OutgoingNotification[];
  }): Promise<SendOutcome> {
    if (d.channel !== 'email') return this.fallback.sendDigest?.(d);
    await sendMail(this.smtp, {
      to: await this.address(d.userId),
      subject: `Le novità di oggi sul registro (${d.items.length})`,
      text: [
        `Oggi ci sono ${d.items.length} novità per te sul registro elettronico.`,
        'Per leggerle accedi al registro:',
        '',
        this.webOrigin,
      ].join('\n'),
    });
  }

  private async address(userId: string): Promise<string> {
    const address = await this.addressOf(userId);
    if (!address) throw new NoAddressError();
    return address;
  }
}

export class NoAddressError extends Error {
  constructor() {
    super('no email address');
    this.name = 'NoAddressError';
  }
}
