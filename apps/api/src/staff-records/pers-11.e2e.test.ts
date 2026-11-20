import { createHash } from 'node:crypto';
import { auditLog, notificationOutbox, staffCertificates } from '@registro/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { inspectPdf } from '../../test/pdf-ua';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';
import { todayInItaly } from '../common/access';

/** Certificates of service and declarations, digital or on paper as the school chose (PERS-11). */
describe.skipIf(!HAS_TEST_DATABASE)('certificates of the personnel, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const today = todayInItaly();

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    await created(
      s.secretary.post('/staff-requests/contracts', {
        userId: s.teacher.userId,
        validFrom: '2024-09-01',
        serviceStartOn: '2024-09-01',
        qualification: 'teacher',
        employmentKind: 'fixed_term_june',
        serviceEndOn: '2025-06-30',
        competitionClass: 'A-12',
        weeklyMinutes: 1080,
      }),
    );
    await created(
      s.secretary.post('/staff-requests/contracts', {
        userId: s.teacher.userId,
        validFrom: '2025-09-01',
        qualification: 'teacher',
        employmentKind: 'permanent',
        competitionClass: 'A-12',
        weeklyMinutes: 1080,
      }),
    );
    await created(s.secretary.post(`/staff-records/${s.teacher.userId}/file`));
  });

  afterAll(async () => {
    await h?.close();
  });

  it('issues a digital service certificate: protocolled, filed, kept with its fingerprint, sent', async () => {
    const res = await s.secretary.post(`/staff-records/${s.teacher.userId}/certificates`, {
      kind: 'service',
      purpose: 'domanda di mutuo',
    });
    expect(res.statusCode).toBe(201);
    const issued = res.json();
    expect(issued).toMatchObject({ form: 'digital' });
    expect(issued.protocolSignature).toMatch(/^\d{7}\/\d{4}$/);
    expect(issued.documentSha256).toMatch(/^[0-9a-f]{64}$/);

    // The person downloads the very document whose fingerprint was kept.
    const pdf = await s.teacher.client.get(`/staff-certificates/${issued.id}/pdf`);
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(createHash('sha256').update(pdf.rawPayload).digest('hex')).toBe(issued.documentSha256);
    // Tagged, in Italian (A11Y-15).
    expect(inspectPdf(pdf.rawPayload)).toMatchObject({
      structTreeRoot: true,
      marked: true,
      lang: 'it-IT',
      displayDocTitle: true,
      fontsEmbedded: true,
      untaggedOperators: 0,
    });

    const mine = (
      await s.teacher.client.get(`/staff-records/${s.teacher.userId}/certificates`)
    ).json();
    expect(mine).toEqual([
      expect.objectContaining({ id: issued.id, kind: 'service', purpose: 'domanda di mutuo' }),
    ]);
    const record = (await s.teacher.client.get(`/staff-records/${s.teacher.userId}`)).json();
    expect(
      record.file.entries.some((e: { subject: string }) => e.subject === 'Certificato di servizio'),
    ).toBe(true);

    const [row] = await h.owner.db
      .select()
      .from(staffCertificates)
      .where(eq(staffCertificates.id, issued.id));
    const periods =
      (row?.content as { periods: { from: string; to: string | null }[] } | undefined)?.periods ??
      [];
    expect(periods.map((p) => [p.from, p.to])).toEqual([
      ['2024-09-01', '2025-06-30'],
      ['2025-09-01', null],
    ]);
    const outbox = await h.owner.db
      .select()
      .from(notificationOutbox)
      .where(
        and(
          eq(notificationOutbox.kind, 'staff_certificate'),
          eq(notificationOutbox.targetId, issued.id),
        ),
      );
    expect(outbox.map((n) => n.userId)).toContain(s.teacher.userId);
    const [audit] = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'staff_certificate.issue'), eq(auditLog.targetId, issued.id)));
    expect(audit?.details).toMatchObject({
      form: 'digital',
      documentSha256: issued.documentSha256,
    });
  });

  it('fills a declaration from a model, never puts its text in the audit log', async () => {
    const issued = (
      await s.secretary.post(`/staff-records/${s.teacher.userId}/certificates`, {
        kind: 'declaration',
        title: 'Dichiarazione di servizio in corso',
        body: 'Si dichiara che {name} presta servizio presso {school} come {qualification} dal {serviceStart}.',
      })
    ).json();
    const [row] = await h.owner.db
      .select()
      .from(staffCertificates)
      .where(eq(staffCertificates.id, issued.id));
    const body = (row?.content as { body: string } | undefined)?.body ?? '';
    expect(body).toContain('docente');
    expect(body).toContain('dal 01/09/2024');
    expect(body).not.toContain('{');
    const [audit] = await h.owner.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.targetId, issued.id));
    expect(JSON.stringify(audit?.details)).not.toContain('presta servizio');
    expect(
      error(
        await s.secretary.post(`/staff-records/${s.teacher.userId}/certificates`, {
          kind: 'declaration',
          title: 'Dichiarazione',
          body: 'Si dichiara che {nome} è in servizio.',
        }),
      ),
    ).toEqual([400, 'unknown_placeholder']);
  });

  it('follows the school: paper by default, the other form only if allowed', async () => {
    const view = (await principal.client.get('/school/staff-certificate-settings')).json();
    expect(view.defaultForm).toBe('digital');
    const { defaults: _defaults, ...settings } = view;
    await created(
      principal.client.post('/school/staff-certificate-settings', {
        ...settings,
        defaultForm: 'paper',
        otherFormAllowed: false,
        signer: 'dsga',
      }),
    );
    const paper = (
      await s.secretary.post(`/staff-records/${s.teacher.userId}/certificates`, { kind: 'service' })
    ).json();
    expect(paper).toMatchObject({ form: 'paper', documentSha256: null });
    const print = await s.secretary.get(`/staff-certificates/${paper.id}/pdf`);
    expect(print.statusCode).toBe(200);
    expect(print.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect(
      error(
        await s.secretary.post(`/staff-records/${s.teacher.userId}/certificates`, {
          kind: 'service',
          form: 'digital',
        }),
      ),
    ).toEqual([422, 'form_not_allowed']);
    expect(
      error(
        await principal.client.post('/school/staff-certificate-settings', {
          ...settings,
          templates: [{ key: 'x_1', title: 'Prova', body: 'Si dichiara {nome} e altro' }],
        }),
      ),
    ).toEqual([400, 'unknown_placeholder']);
    expect(error(await s.secretary.post('/school/staff-certificate-settings', settings))).toEqual([
      403,
      'role_required',
    ]);
    await created(principal.client.post('/school/staff-certificate-settings', settings));
  });

  it('answers a request of the desk: the office issues it, nobody decides it', async () => {
    const request = (
      await s.teacher.client.post('/staff-requests', {
        kind: 'certificate',
        startsOn: today,
        endsOn: today,
        reason: 'Certificato di servizio per graduatoria',
      })
    ).json();
    expect(request.status).toBe('pending');
    expect(request.staffAbsenceId).toBeNull();
    const pending = (await s.secretary.get('/staff-certificates/requests')).json();
    expect(pending.map((r: { id: string }) => r.id)).toContain(request.id);
    expect(
      (await principal.client.get('/staff-requests/to-decide'))
        .json()
        .map((r: { id: string }) => r.id),
    ).not.toContain(request.id);
    expect(
      error(
        await principal.client.post(`/staff-requests/${request.id}/decide`, { status: 'approved' }),
      ),
    ).toEqual([422, 'issued_by_office']);
    expect(
      error(
        await s.secretary.post(`/staff-records/${s.otherTeacher.userId}/certificates`, {
          kind: 'declaration',
          title: 'Dichiarazione',
          body: 'Si dichiara che {name} è in servizio.',
          requestId: request.id,
        }),
      ),
    ).toEqual([422, 'other_person']);
    await created(
      s.secretary.post(`/staff-records/${s.teacher.userId}/certificates`, {
        kind: 'service',
        requestId: request.id,
      }),
    );
    const mine = (await s.teacher.client.get('/staff-requests/mine')).json();
    expect(mine.find((r: { id: string }) => r.id === request.id)).toMatchObject({
      status: 'approved',
    });
    expect(
      error(
        await s.secretary.post(`/staff-records/${s.teacher.userId}/certificates`, {
          kind: 'service',
          requestId: request.id,
        }),
      ),
    ).toEqual([422, 'already_issued']);
  });

  it('takes a request of a certificate from the principal too: nobody decides it', async () => {
    const res = await principal.client.post('/staff-requests', {
      kind: 'certificate',
      startsOn: today,
      endsOn: today,
      reason: 'Certificato di servizio',
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().status).toBe('pending');
    const pending = (await s.secretary.get('/staff-certificates/requests')).json();
    expect(pending.map((r: { id: string }) => r.id)).toContain(res.json().id);
  });

  it('is issued by the office only, read by the person, cancelled with a reason', async () => {
    expect(
      error(
        await s.teacher.client.post(`/staff-records/${s.teacher.userId}/certificates`, {
          kind: 'service',
        }),
      ),
    ).toEqual([403, 'role_required']);
    const list = (await s.secretary.get(`/staff-records/${s.teacher.userId}/certificates`)).json();
    const first = list[0].id as string;
    expect(error(await s.otherTeacher.client.get(`/staff-certificates/${first}/pdf`))).toEqual([
      404,
      'staff_certificate_not_found',
    ]);
    expect(
      error(await s.otherTeacher.client.get(`/staff-records/${s.teacher.userId}/certificates`)),
    ).toEqual([403, 'role_required']);
    await created(s.secretary.post(`/staff-certificates/${first}/cancel`, { reason: 'Errato' }));
    expect(
      error(await s.secretary.post(`/staff-certificates/${first}/cancel`, { reason: 'Ancora' })),
    ).toEqual([422, 'already_cancelled']);
    // A person without a legal position has no service to certify.
    expect(
      error(
        await s.secretary.post(`/staff-records/${s.otherTeacher.userId}/certificates`, {
          kind: 'service',
        }),
      ),
    ).toEqual([422, 'no_service_periods']);
  });
});
