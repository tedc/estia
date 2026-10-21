import { createDatabase, type DatabaseHandle, notificationOutbox, users } from '@registro/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startFakeSmtp } from '../../test/fake-smtp';
import { APP_URL, HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, type SchoolFixture, setUpSchool } from '../../test/school';
import { deliverPending, LogTransport, MAX_ATTEMPTS } from './deliver';
import { EmailTransport } from './email';

/** The worker sends the email channel by SMTP, and retries a refusing server until `failed`. */
describe.skipIf(!HAS_TEST_DATABASE)('notification worker by email (NOT-2)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let app: DatabaseHandle;
  let smtp: Awaited<ReturnType<typeof startFakeSmtp>>;
  let transport: EmailTransport;
  const only = () => ({ onlySchools: [s.schoolId] });
  const emailRows = async () =>
    (
      await h.owner.db
        .select()
        .from(notificationOutbox)
        .where(eq(notificationOutbox.userId, s.parent.userId))
    ).filter((r) => r.mode === 'immediate' && r.channel === 'email');
  const grade = (date: string) =>
    created(
      s.teacher.client.post('/grades', {
        studentId: s.studentId,
        subjectId: s.subjectId,
        date,
        kind: 'oral',
        written: '7',
      }),
    );

  beforeAll(async () => {
    h = await startHarness();
    app = createDatabase(APP_URL as string);
    s = await setUpSchool(h);
    // The parent wants grades by email at once (the default is the daily digest).
    await created(
      s.parent.client.post('/me/notification-preferences', {
        kind: 'grade',
        channel: 'email',
        mode: 'immediate',
      }),
    );
    smtp = await startFakeSmtp();
    transport = new EmailTransport(
      {
        host: '127.0.0.1',
        port: smtp.port,
        secure: false,
        allowInsecure: true,
        from: 'Registro <registro@scuola.example>',
      },
      async (userId) =>
        (await h.auth.db.select({ email: users.email }).from(users).where(eq(users.id, userId)))[0]
          ?.email ?? null,
      'https://registro.scuola.example',
      new LogTransport(() => undefined),
    );
  });

  afterAll(async () => {
    await smtp?.close();
    await app?.close();
    await h?.close();
  });

  it('sends the notification to the address of the person, without the grade', async () => {
    await grade('2026-10-21');
    expect((await emailRows()).length).toBeGreaterThan(0);
    await deliverPending(app.db, transport, only());
    const [email] = await h.auth.db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, s.parent.userId));
    const mail = smtp.received.find((m) => m.to === email?.email);
    expect(mail?.data).toMatch(/^Subject: Un nuovo voto sul registro$/m);
    expect(mail?.text).not.toMatch(/7|Storia|Verdi/);
    for (const row of await emailRows()) expect(row.status).toBe('sent');
  });

  it('retries while the server refuses, then gives up', async () => {
    await grade('2026-10-22');
    smtp.state.refuse = 451;
    for (let i = 0; i < MAX_ATTEMPTS; i++) await deliverPending(app.db, transport, only());
    smtp.state.refuse = 0;
    const failed = (await emailRows()).filter((r) => r.status !== 'sent');
    expect(failed.length).toBeGreaterThan(0);
    for (const row of failed)
      expect(row).toMatchObject({
        status: 'failed',
        attempts: MAX_ATTEMPTS,
        lastError: 'SmtpError',
      });
  });
});
