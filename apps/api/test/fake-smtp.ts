import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer, type Server, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TLSSocket } from 'node:tls';

export interface ReceivedMail {
  from: string;
  to: string;
  data: string;
  /** The decoded text of the body (base64, as the client sends it). */
  text: string;
  /** Whether the message came over TLS (after STARTTLS). */
  encrypted: boolean;
}

/** A self-signed certificate for `localhost`, made with openssl for the test run. */
export function testCertificate(): { key: string; cert: string } {
  const dir = mkdtempSync(join(tmpdir(), 'registro-smtp-'));
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-subj',
      '/CN=localhost',
      '-addext',
      'subjectAltName=DNS:localhost',
      '-keyout',
      join(dir, 'key.pem'),
      '-out',
      join(dir, 'cert.pem'),
    ],
    { stdio: 'ignore' },
  );
  return {
    key: readFileSync(join(dir, 'key.pem'), 'utf8'),
    cert: readFileSync(join(dir, 'cert.pem'), 'utf8'),
  };
}

/**
 * An SMTP server for tests, on 127.0.0.1: it records what it receives, offers STARTTLS when
 * given a certificate, and can refuse recipients with a temporary error (`state.refuse = 451`)
 * to exercise the retries.
 */
export async function startFakeSmtp(
  options: { refuse?: number; tls?: { key: string; cert: string } } = {},
) {
  const received: ReceivedMail[] = [];
  const state = { refuse: options.refuse ?? 0 };
  const attach = (socket: Socket | TLSSocket, encrypted: boolean) => {
    socket.setEncoding('utf8');
    let buffer = '';
    let mail: { from?: string; to?: string } = {};
    let inData = false;
    const reply = (line: string) => socket.write(`${line}\r\n`);
    const onData = (chunk: string) => {
      buffer += chunk;
      while (true) {
        if (inData) {
          const end = buffer.indexOf('\r\n.\r\n');
          if (end < 0) return;
          const data = buffer.slice(0, end);
          buffer = buffer.slice(end + 5);
          inData = false;
          const body = data.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n/g, '');
          received.push({
            from: mail.from ?? '',
            to: mail.to ?? '',
            data,
            text: Buffer.from(body, 'base64').toString('utf8'),
            encrypted,
          });
          mail = {};
          reply('250 queued');
          continue;
        }
        const end = buffer.indexOf('\r\n');
        if (end < 0) return;
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const verb = line.split(' ')[0]?.toUpperCase();
        if (verb === 'EHLO')
          reply(
            options.tls && !encrypted
              ? '250-fake\r\n250-8BITMIME\r\n250 STARTTLS'
              : '250-fake\r\n250-AUTH PLAIN\r\n250 8BITMIME',
          );
        else if (verb === 'STARTTLS' && options.tls && !encrypted) {
          reply('220 ready');
          socket.removeListener('data', onData);
          const secure = new TLSSocket(socket as Socket, {
            isServer: true,
            key: options.tls.key,
            cert: options.tls.cert,
          });
          attach(secure, true);
          return;
        } else if (verb === 'AUTH') reply(encrypted ? '235 ok' : '538 encryption required');
        else if (verb === 'MAIL') {
          mail.from = /<([^>]*)>/.exec(line)?.[1] ?? '';
          reply('250 ok');
        } else if (verb === 'RCPT') {
          if (state.refuse) reply(`${state.refuse} try again later`);
          else {
            mail.to = /<([^>]*)>/.exec(line)?.[1] ?? '';
            reply('250 ok');
          }
        } else if (verb === 'DATA') {
          inData = true;
          reply('354 go ahead');
        } else if (verb === 'QUIT') {
          reply('221 bye');
          socket.end();
        } else reply('502 not implemented');
      }
    };
    socket.on('data', onData);
    socket.on('error', () => undefined);
  };
  const server: Server = createServer((socket) => {
    attach(socket, false);
    socket.write('220 fake ESMTP\r\n');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return {
    port,
    received,
    state,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
