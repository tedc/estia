import { createHash, randomUUID } from 'node:crypto';
import { HttpStatus } from '@nestjs/common';
import { ApiError } from '../common/api-errors';
import type { AppConfig } from '../config';

/**
 * The school's PEC mailbox (posta elettronica certificata), as the protocol sees it: messages
 * received, each with the whole message (.eml) whose hash goes on the protocol entry, and
 * messages sent. The real driver (IMAP/SMTP of the PEC provider) is still to be written; the
 * `fake` driver keeps the mailbox in memory for development and tests.
 */
export interface PecMessage {
  /** The Message-ID of the PEC: unique, it says whether a message was already protocolled. */
  messageId: string;
  from: string;
  subject: string;
  receivedAt: Date;
  /** The whole message as received (.eml): its SHA-256 is the fingerprint on the protocol. */
  eml: Buffer;
}

export interface OutgoingPec {
  to: string;
  subject: string;
  body: string;
}

export interface PecGateway {
  /** Messages in the inbox of the school's PEC address. */
  inbox(schoolId: string): Promise<PecMessage[]>;
  /** Sends a message; the receipt (ricevuta di accettazione) id comes back. */
  send(schoolId: string, message: OutgoingPec): Promise<{ messageId: string; eml: Buffer }>;
}

/** Development and tests: a mailbox per school in memory. */
export class FakePecGateway implements PecGateway {
  private readonly boxes = new Map<string, PecMessage[]>();
  readonly sent: { schoolId: string; message: OutgoingPec }[] = [];

  /** Test helper: a message arrives in the school's inbox. */
  deliver(schoolId: string, message: Omit<PecMessage, 'eml'> & { eml?: Buffer }): PecMessage {
    const full = {
      ...message,
      eml:
        message.eml ?? Buffer.from(`From: ${message.from}\r\nSubject: ${message.subject}\r\n\r\n`),
    };
    this.boxes.set(schoolId, [...(this.boxes.get(schoolId) ?? []), full]);
    return full;
  }

  async inbox(schoolId: string): Promise<PecMessage[]> {
    return [...(this.boxes.get(schoolId) ?? [])];
  }

  async send(schoolId: string, message: OutgoingPec) {
    this.sent.push({ schoolId, message });
    const eml = Buffer.from(
      `To: ${message.to}\r\nSubject: ${message.subject}\r\n\r\n${message.body}`,
    );
    return { messageId: `<${randomUUID()}@pec.fake>`, eml };
  }
}

export function sha256Of(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

const pecUnavailable = () =>
  new ApiError(
    HttpStatus.SERVICE_UNAVAILABLE,
    'pec_unavailable',
    'La PEC della scuola non è collegata al registro: protocolla a mano i messaggi PEC.',
  );

/**
 * No PEC mailbox (`PEC_DRIVER=none`, the default in production until the real driver exists):
 * every call answers 503, so nothing is protocolled as sent or received when it was not.
 */
export class DisabledPecGateway implements PecGateway {
  async inbox(): Promise<never> {
    throw pecUnavailable();
  }

  async send(): Promise<never> {
    throw pecUnavailable();
  }
}

export function createPecGateway(config: AppConfig): PecGateway {
  if (config.PEC_DRIVER === 'fake') return new FakePecGateway();
  if (config.PEC_DRIVER === 'none') return new DisabledPecGateway();
  throw new Error(`no PEC driver "${config.PEC_DRIVER}"`);
}
