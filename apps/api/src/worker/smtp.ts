import { randomUUID } from 'node:crypto';
import { connect as connectTcp, type Socket } from 'node:net';
import { connect as connectTls, type TLSSocket } from 'node:tls';

/**
 * A minimal SMTP client (RFC 5321) for the notification worker, on Node's own sockets: no extra
 * dependency. Implicit TLS (port 465) or STARTTLS, required unless `allowInsecure` (a server on
 * this machine, in development and tests); AUTH PLAIN over TLS only. One message per connection.
 */
export interface SmtpOptions {
  host: string;
  port: number;
  /** Implicit TLS from the first byte (port 465); otherwise STARTTLS. */
  secure: boolean;
  user?: string;
  password?: string;
  /** The sender, e.g. `Registro <registro@scuola.example>`. */
  from: string;
  /** Plain text without STARTTLS: only for a server on this machine. */
  allowInsecure?: boolean;
  /** The name in EHLO. */
  clientName?: string;
  timeoutMs?: number;
  /** A certificate authority to trust besides the system ones (a private relay; tests). */
  ca?: string;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/** A reply of the server that is not the one expected: `code` says if it is worth retrying. */
export class SmtpError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
    this.name = 'SmtpError';
  }

  /** 4xx: the server asks to try again later. */
  get temporary(): boolean {
    return this.code >= 400 && this.code < 500;
  }
}

export async function sendMail(options: SmtpOptions, message: MailMessage): Promise<void> {
  const address = (value: string) => /<([^>]+)>/.exec(value)?.[1] ?? value.trim();
  for (const value of [options.from, message.to])
    if (/[\r\n]/.test(value) || !/^[^\s@<>]+@[^\s@<>]+$/.test(address(value)))
      throw new SmtpError(0, 'invalid address');
  if (/[\r\n]/.test(message.subject)) throw new SmtpError(0, 'invalid subject');
  const local = ['localhost', '127.0.0.1', '::1'].includes(options.host);
  if (!options.secure && options.allowInsecure && !local)
    throw new SmtpError(0, 'plain SMTP is allowed only to a server on this machine');

  let conn = new Connection(
    options.secure
      ? connectTls({
          host: options.host,
          port: options.port,
          servername: options.host,
          ...(options.ca ? { ca: options.ca } : {}),
        })
      : connectTcp({ host: options.host, port: options.port }),
    options.timeoutMs ?? 15_000,
  );
  try {
    await conn.expect(220);
    const name = options.clientName ?? 'registro';
    let features = await conn.command(`EHLO ${name}`, 250);
    let encrypted = options.secure;
    if (!encrypted) {
      if (/^STARTTLS$/im.test(features.replace(/^\d{3}[- ]/gm, ''))) {
        await conn.command('STARTTLS', 220);
        conn = await conn.upgrade(options.host, options.ca);
        encrypted = true;
        features = await conn.command(`EHLO ${name}`, 250);
      } else if (!options.allowInsecure) {
        throw new SmtpError(0, 'the server offers no STARTTLS');
      }
    }
    if (options.user) {
      if (!encrypted) throw new SmtpError(0, 'no credentials over plain text');
      const token = Buffer.from(`\0${options.user}\0${options.password ?? ''}`).toString('base64');
      await conn.command(`AUTH PLAIN ${token}`, 235);
    }
    await conn.command(`MAIL FROM:<${address(options.from)}>`, 250);
    await conn.command(`RCPT TO:<${address(message.to)}>`, [250, 251]);
    await conn.command('DATA', 354);
    await conn.command(`${formatMessage(options.from, message)}\r\n.`, 250);
    await conn.command('QUIT', 221).catch(() => undefined);
  } finally {
    conn.close();
  }
}

/**
 * The language of every message of the register: a screen reader reads it with the Italian voice
 * (EN 301 549 10.3.1). The push notifications say the same (`lang: 'it'` in push.ts).
 */
export const MAIL_LANGUAGE = 'it';

/**
 * An HTML part, if a message ever has one: a whole document that declares its language. The
 * messages are plain text today; this is what an HTML part must be wrapped in.
 */
export function mailHtmlDocument(title: string, bodyHtml: string): string {
  const escaped = title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!DOCTYPE html><html lang="${MAIL_LANGUAGE}"><head><meta charset="utf-8"><title>${escaped}</title></head><body>${bodyHtml}</body></html>`;
}

/** Headers and a base64 body, UTF-8; lines starting with a dot are not possible in base64. */
export function formatMessage(from: string, message: MailMessage): string {
  const domain = /@([^>\s]+)/.exec(from)?.[1] ?? 'registro.invalid';
  const encode = (value: string) =>
    /^[\x20-\x7e]*$/.test(value)
      ? value
      : `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
  const body = Buffer.from(message.text.replace(/\r?\n/g, '\r\n'), 'utf8')
    .toString('base64')
    .replace(/.{1,76}/g, '$&\r\n')
    .trimEnd();
  return [
    `From: ${from}`,
    `To: ${message.to}`,
    `Subject: ${encode(message.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
    `Content-Language: ${MAIL_LANGUAGE}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    'Auto-Submitted: auto-generated',
    '',
    body,
  ].join('\r\n');
}

/** Lines in, replies out: a reply is complete at a line `NNN text` (not `NNN-text`). */
class Connection {
  private buffer = '';
  private waiting: ((reply: { code: number; text: string } | Error) => void) | null = null;
  private failure: Error | null = null;

  constructor(
    private readonly socket: Socket | TLSSocket,
    private readonly timeoutMs: number,
  ) {
    socket.setEncoding('utf8');
    socket.setTimeout(timeoutMs, () => this.fail(new SmtpError(0, 'timeout')));
    socket.on('data', (chunk: string) => {
      this.buffer += chunk;
      this.deliver();
    });
    socket.on('error', (error) => this.fail(error));
    socket.on('close', () => this.fail(new SmtpError(0, 'connection closed')));
  }

  expect(code: number | number[]): Promise<string> {
    return this.read().then((reply) => {
      const codes = Array.isArray(code) ? code : [code];
      if (!codes.includes(reply.code))
        throw new SmtpError(reply.code, reply.text.split('\r\n')[0] ?? '');
      return reply.text;
    });
  }

  command(line: string, code: number | number[]): Promise<string> {
    this.socket.write(`${line}\r\n`);
    return this.expect(code);
  }

  /** STARTTLS: the same socket, encrypted, the certificate checked against `host`. */
  upgrade(host: string, ca?: string): Promise<Connection> {
    this.socket.removeAllListeners('data');
    this.socket.removeAllListeners('close');
    this.socket.removeAllListeners('error');
    return new Promise((resolve, reject) => {
      const tlsOptions = { socket: this.socket as Socket, servername: host, ...(ca ? { ca } : {}) };
      const secure = connectTls(tlsOptions, () => resolve(new Connection(secure, this.timeoutMs)));
      secure.once('error', reject);
    });
  }

  close(): void {
    this.socket.destroy();
  }

  private read(): Promise<{ code: number; text: string }> {
    if (this.failure) return Promise.reject(this.failure);
    return new Promise((resolve, reject) => {
      this.waiting = (reply) => (reply instanceof Error ? reject(reply) : resolve(reply));
      this.deliver();
    });
  }

  private deliver(): void {
    if (!this.waiting) return;
    const match = /(?:^|\r\n)(\d{3}) [^\r\n]*\r\n/.exec(this.buffer);
    if (!match) return;
    const end = match.index + match[0].length;
    const text = this.buffer.slice(0, end).replace(/\r\n$/, '');
    this.buffer = this.buffer.slice(end);
    const done = this.waiting;
    this.waiting = null;
    done({ code: Number(match[1]), text });
  }

  private fail(error: Error): void {
    this.failure ??= error;
    const done = this.waiting;
    this.waiting = null;
    done?.(error);
  }
}
