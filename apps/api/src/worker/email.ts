import type { NotificationKind } from '@registro/domain';
import type { NotificationTransport, OutgoingNotification } from './deliver';
import { type MailMessage, type SmtpOptions, sendMail } from './smtp';

/** What a message says by kind: never the act itself (no grade, no name, no text). */
const SUBJECTS: Record<NotificationKind, string> = {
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
};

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
        'la scuola ti ha dato accesso al registro elettronico. Scegli la tua password da qui',
        '(il collegamento vale tre giorni e si usa una volta sola):',
        '',
        n.link ?? webOrigin,
        '',
        'Se non aspettavi questo messaggio, ignoralo.',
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
 * channels go to `fallback` until they exist (push, NOT-3). The address is read at delivery.
 */
export class EmailTransport implements NotificationTransport {
  constructor(
    private readonly smtp: SmtpOptions,
    private readonly addressOf: (userId: string) => Promise<string | null>,
    private readonly webOrigin: string,
    private readonly fallback: NotificationTransport,
  ) {}

  async send(n: OutgoingNotification): Promise<void> {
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
  }): Promise<void> {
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
