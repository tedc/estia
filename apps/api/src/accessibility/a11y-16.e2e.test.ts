import { accessibilityReports, auditLog } from '@registro/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, type Client, error, type SchoolFixture, setUpSchool } from '../../test/school';

/**
 * Accessibility statement and reports (A11Y-16): the presidenza sets the statement on
 * form.agid.gov.it and the contact; anyone reports a barrier from the public form; the report is
 * in audit_log, the presidenza sees it with the days left of the 30 and answers it once.
 */
describe.skipIf(!HAS_TEST_DATABASE)('accessibility statement and reports', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let ministryCode: string;
  const publicGet = () =>
    h.app.inject({ method: 'GET', url: `/public/schools/${ministryCode}/accessibility` });
  const report = (payload: Record<string, unknown>) =>
    h.app.inject({
      method: 'POST',
      url: `/public/schools/${ministryCode}/accessibility/reports`,
      payload,
    });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    ministryCode = (await s.secretary.get('/me/school')).json().ministryCode;
    principal = await addMember(s, 'principal', 'Dirigente Esposito');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('links nothing until the presidenza sets the statement, then the AgID page', async () => {
    const before = (await publicGet()).json();
    expect(before).toMatchObject({
      statementUrl: null,
      contactEmail: null,
      responseDays: 30,
      school: { ministryCode },
    });
    expect(before.agidProcedureUrl).toMatch(/^https:\/\//);

    expect(
      error(
        await principal.client.post('/school/accessibility-settings', {
          statementUrl: 'https://scuola.example.it/accessibilita',
          contactEmail: null,
        }),
      ),
    ).toEqual([400, 'statement_url_invalid']);
    expect(
      error(
        await principal.client.post('/school/accessibility-settings', {
          statementUrl: null,
          contactEmail: 'non-una-email',
        }),
      ),
    ).toEqual([400, 'contact_email_invalid']);
    // The office does not decide it: the presidenza does.
    expect(
      (
        await s.secretary.post('/school/accessibility-settings', {
          statementUrl: null,
          contactEmail: null,
        })
      ).statusCode,
    ).toBe(403);

    const saved = await principal.client.post('/school/accessibility-settings', {
      statementUrl: 'https://form.agid.gov.it/view/esempio-0001',
      contactEmail: 'accessibilita@scuola.example.it',
    });
    expect(saved.statusCode, saved.body).toBe(201);
    expect((await publicGet()).json()).toMatchObject({
      statementUrl: 'https://form.agid.gov.it/view/esempio-0001',
      contactEmail: 'accessibilita@scuola.example.it',
    });
    // Signed in, every role sees the same links: the mother too.
    const links = await s.parent.client.get('/accessibility');
    expect(links.statusCode, links.body).toBe(200);
    expect(links.json().statementUrl).toBe('https://form.agid.gov.it/view/esempio-0001');
  });

  it('takes a report from anyone, audited, seen and answered once by the presidenza', async () => {
    expect(error(await report({ body: '   ' }))).toEqual([400, 'body_missing']);
    expect(error(await report({ body: 'Testo', website: 'http://spam' }))).toEqual([
      400,
      'looks_automated',
    ]);
    expect(
      (
        await h.app.inject({
          method: 'POST',
          url: '/public/schools/NOSUCH000/accessibility/reports',
          payload: { body: 'Testo' },
        })
      ).statusCode,
    ).toBe(404);

    const sent = await report({
      body: 'Nell’albo online i documenti non si aprono con la tastiera.',
      contactEmail: 'genitore@example.it',
      page: `/scuole/${ministryCode}/albo`,
    });
    expect(sent.statusCode, sent.body).toBe(201);
    const { id, answerBy } = sent.json();
    expect(new Date(answerBy).getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);

    const [trace] = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.targetId, id), eq(auditLog.action, 'accessibility_report.submit')));
    expect(trace).toMatchObject({ actorKind: 'system', schoolId: s.schoolId });
    // Neither the text nor the contact in the trace: the row has them.
    expect(JSON.stringify(trace?.details)).not.toContain('genitore@example.it');

    // Only the presidenza sees the reports.
    expect((await s.teacher.client.get('/accessibility-reports')).statusCode).toBe(403);
    const list = (await principal.client.get('/accessibility-reports')).json();
    expect(list).toEqual([
      expect.objectContaining({
        id,
        contactEmail: 'genitore@example.it',
        answer: null,
        daysLeft: 30,
      }),
    ]);

    const answered = await principal.client.post(`/accessibility-reports/${id}/answer`, {
      answer: 'Grazie: corretto, ora i documenti si aprono con Invio.',
    });
    expect(answered.statusCode, answered.body).toBe(201);
    expect(
      error(
        await principal.client.post(`/accessibility-reports/${id}/answer`, { answer: 'Di nuovo' }),
      ),
    ).toEqual([422, 'accessibility_report_answered']);
    const [row] = await h.owner.db
      .select()
      .from(accessibilityReports)
      .where(eq(accessibilityReports.id, id));
    expect(row).toMatchObject({ answeredBy: principal.userId });
    const [answerTrace] = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.targetId, id), eq(auditLog.action, 'accessibility_report.answer')));
    expect(answerTrace).toMatchObject({ actorKind: 'human', actorId: principal.userId });
    expect((await principal.client.get('/accessibility-reports')).json()[0]).toMatchObject({
      daysLeft: null,
      answer: 'Grazie: corretto, ora i documenti si aprono con Invio.',
    });
  });

  it('records a report that came by email, with its own 30 days (hybrid)', async () => {
    const day = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);
    const payload = {
      body: 'Per email: il PDF della circolare non ha testo leggibile.',
      contactEmail: 'nonno@example.it',
      receivedVia: 'email',
      receivedOn: day,
    };
    // The teacher does not record it; the presidenza does, never with a day to come.
    expect((await s.teacher.client.post('/accessibility-reports', payload)).statusCode).toBe(403);
    expect(
      error(
        await principal.client.post('/accessibility-reports', {
          ...payload,
          receivedOn: '2999-01-01',
        }),
      ),
    ).toEqual([400, 'received_on_future']);
    const recorded = await principal.client.post('/accessibility-reports', payload);
    expect(recorded.statusCode, recorded.body).toBe(201);
    const { id } = recorded.json();
    const row = (await principal.client.get('/accessibility-reports'))
      .json()
      .find((r: { id: string }) => r.id === id);
    expect(row).toMatchObject({
      receivedVia: 'email',
      recordedBy: principal.userId,
      contactEmail: 'nonno@example.it',
    });
    expect(row.daysLeft).toBeGreaterThanOrEqual(20);
    expect(row.daysLeft).toBeLessThanOrEqual(21);
    const [trace] = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.targetId, id), eq(auditLog.action, 'accessibility_report.record')));
    expect(trace).toMatchObject({ actorKind: 'human', actorId: principal.userId });
  });
});
