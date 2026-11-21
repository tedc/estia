import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startFakeSmtp, testCertificate } from '../../test/fake-smtp';
import { notificationMail } from './email';
import { formatMessage, mailHtmlDocument, SmtpError, sendMail } from './smtp';

describe('the SMTP client of the worker', () => {
  let smtp: Awaited<ReturnType<typeof startFakeSmtp>>;
  const options = () => ({
    host: '127.0.0.1',
    port: smtp.port,
    secure: false,
    allowInsecure: true,
    from: 'Registro <registro@scuola.example>',
  });

  beforeAll(async () => {
    smtp = await startFakeSmtp();
  });

  afterAll(async () => {
    await smtp?.close();
  });

  it('sends a message in UTF-8 that says nothing of the act', async () => {
    const mail = notificationMail({ kind: 'absence' }, 'https://registro.scuola.example');
    await sendMail(options(), { to: 'mamma.verdi@example.test', ...mail });
    const [received] = smtp.received;
    expect(received).toMatchObject({
      from: 'registro@scuola.example',
      to: 'mamma.verdi@example.test',
    });
    expect(received?.data).toMatch(/^Subject: =\?UTF-8\?B\?/m);
    // Its language, for a screen reader set to another one (A11Y-18).
    expect(received?.data).toMatch(/^Content-Language: it\r?$/m);
    expect(received?.text).toContain('https://registro.scuola.example');
    expect(received?.text).not.toMatch(/\d/);
  });

  it('reports a temporary refusal, and refuses unsafe settings before connecting', async () => {
    smtp.state.refuse = 451;
    const failure = await sendMail(options(), {
      to: 'papa.verdi@example.test',
      subject: 'x',
      text: 'y',
    }).catch((e) => e);
    smtp.state.refuse = 0;
    expect(failure).toBeInstanceOf(SmtpError);
    expect(failure.temporary).toBe(true);
    await expect(
      sendMail(
        { ...options(), host: 'smtp.example.test' },
        { to: 'a@example.test', subject: 'x', text: 'y' },
      ),
    ).rejects.toThrow(/only to a server on this machine/);
    await expect(
      sendMail(options(), { to: 'a@example.test\r\nBcc: b@example.test', subject: 'x', text: 'y' }),
    ).rejects.toThrow(/invalid address/);
    // Without STARTTLS and without the local exception: no message in clear text.
    await expect(
      sendMail(
        { ...options(), allowInsecure: false },
        { to: 'a@example.test', subject: 'x', text: 'y' },
      ),
    ).rejects.toThrow(/no STARTTLS/);
  });

  it('upgrades with STARTTLS, checking the certificate, and authenticates only then', async () => {
    const certificate = testCertificate();
    const secure = await startFakeSmtp({ tls: certificate });
    try {
      const tlsOptions = {
        host: 'localhost',
        port: secure.port,
        secure: false,
        from: 'registro@scuola.example',
        user: 'registro',
        password: 'segreto-di-prova',
      };
      // An unknown certificate is refused.
      await expect(
        sendMail(tlsOptions, { to: 'a@example.test', subject: 'x', text: 'y' }),
      ).rejects.toThrow();
      await sendMail(
        { ...tlsOptions, ca: certificate.cert },
        { to: 'a@example.test', subject: 'Prova', text: 'Testo' },
      );
      expect(secure.received).toMatchObject([
        { to: 'a@example.test', encrypted: true, text: 'Testo' },
      ]);
    } finally {
      await secure.close();
    }
  });

  it('declares the language in the headers and in an HTML part', () => {
    const raw = formatMessage('Registro <registro@scuola.example>', {
      to: 'mamma.verdi@example.test',
      subject: 'Avviso',
      text: 'Testo',
    });
    const headers = raw.split('\r\n\r\n')[0]?.split('\r\n') ?? [];
    expect(headers).toContain('Content-Language: it');
    const html = mailHtmlDocument('Avviso <prova>', '<p>Testo</p>');
    expect(html).toMatch(/^<!DOCTYPE html><html lang="it">/);
    expect(html).toContain('<title>Avviso &lt;prova&gt;</title>');
  });
});
