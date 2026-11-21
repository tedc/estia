import { createDatabase, type DatabaseHandle } from '@registro/db';
import { addDays } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_URL, HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, type Client, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { todayInItaly } from '../common/access';
import { STORAGE } from '../common/tokens';
import { deliverMadMails, eraseDueMad } from '../worker/mad';
import type { MailMessage } from '../worker/smtp';

const SITE = 'https://www.istituto-di-prova.example';
const PDF = Buffer.from('%PDF-1.4\n% curriculum di prova\n%%EOF\n');

/** A codice fiscale of the right shape, different at every run. */
function taxCode(): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const pick = () => letters[Math.floor(Math.random() * letters.length)];
  return `${Array.from({ length: 6 }, pick).join('')}90A41H501${pick()}`;
}

/** Messe a disposizione from the public form to the convocation and the erasure (PERS-10). */
describe.skipIf(!HAS_TEST_DATABASE)('messe a disposizione, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let other: SchoolFixture;
  let principal: Client;
  let app: DatabaseHandle;
  let base: string;
  const outbox: MailMessage[] = [];
  const mailer = async (m: MailMessage) => {
    outbox.push(m);
  };
  const cf = taxCode();
  const email = `mad-${Date.now()}@example.test`;
  const offer = {
    familyName: 'Bianchi',
    givenName: 'Anna',
    taxCode: cf,
    birthDate: '1990-01-01',
    email,
    posts: ['a12', 'ADSS'],
    qualifications: 'Laurea magistrale in Lettere moderne',
    declarationAccepted: true,
    privacyAccepted: true,
  };
  const publicPost = (url: string, payload: unknown) =>
    h.app.inject({
      method: 'POST',
      url: `${base}${url}`,
      headers: { origin: SITE, 'content-type': 'application/json' },
      payload: payload as object,
    });
  const upload = (id: string, key: string, bytes = PDF) =>
    h.app.inject({
      method: 'POST',
      url: `${base}/${id}/curriculum?key=${key}&filename=cv.pdf`,
      headers: { origin: SITE, 'content-type': 'application/octet-stream' },
      payload: bytes,
    });
  const deliver = () => deliverMadMails(app.db, mailer, SITE, { onlySchools: [s.schoolId] });
  const tokenOf = (m: MailMessage | undefined) => {
    const match = /[?&]d=([^&\s]+)&t=([A-Za-z0-9_-]+)/.exec(m?.text ?? '');
    return { id: match?.[1] as string, token: match?.[2] as string };
  };

  beforeAll(async () => {
    h = await startHarness();
    app = createDatabase(APP_URL as string);
    s = await setUpSchool(h);
    other = await setUpSchool(h);
    principal = (await addMember(s, 'principal', 'Dirigente')).client;
    base = `/public/schools/TEST${s.schoolId.slice(-8)}/mad`;
  });

  afterAll(async () => {
    await app?.close();
    await h?.close();
  });

  it('is closed until the presidenza opens it, with the school’s choices', async () => {
    const form = await h.app.inject({ method: 'GET', url: base, headers: { origin: SITE } });
    expect(form.statusCode).toBe(200);
    expect(form.headers['access-control-allow-origin']).toBe('*');
    expect(form.json()).toMatchObject({
      open: false,
      curriculumRequired: true,
      retentionMonths: 12,
    });
    expect(error(await publicPost('', offer))).toEqual([422, 'mad_closed']);

    const { defaults, ...settings } = (await principal.get('/school/mad-settings')).json();
    expect(defaults.privacyNotice).toBe(settings.privacyNotice);
    const opened = { ...settings, open: true, retentionMonths: 6 };
    expect(error(await s.teacher.client.post('/school/mad-settings', opened))[0]).toBe(403);
    expect(
      error(
        await principal.post('/school/mad-settings', { ...opened, registrarId: s.teacher.userId }),
      ),
    ).toEqual([422, 'mad_registrar_not_staff']);
    expect(
      error(await principal.post('/school/mad-settings', { ...opened, protocolClassCode: 'XV.9' })),
    ).toEqual([422, 'protocol_class_missing']);
    expect((await principal.post('/school/mad-settings', opened)).statusCode).toBe(201);
    expect((await h.app.inject({ method: 'GET', url: base })).json().open).toBe(true);
  });

  it('accepts from the school site, refuses robots and wrong keys', async () => {
    const preflight = await h.app.inject({
      method: 'OPTIONS',
      url: base,
      headers: {
        origin: SITE,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type',
      },
    });
    expect(preflight.statusCode).toBeLessThan(300);
    expect(preflight.headers['access-control-allow-origin']).toBe('*');
    expect(error(await publicPost('', { ...offer, website: 'http://spam' }))).toEqual([
      400,
      'looks_automated',
    ]);
    const submitted = await publicPost('', offer);
    expect(submitted.statusCode).toBe(201);
    const { id, uploadKey } = submitted.json();
    expect(error(await upload(id, 'x'.repeat(43)))).toEqual([404, 'mad_link_invalid']);
    expect((await upload(id, uploadKey, Buffer.from('not a document'))).statusCode).toBe(400);
    expect((await upload(id, uploadKey)).statusCode).toBe(201);
    expect(error(await upload(id, uploadKey))).toEqual([422, 'mad_curriculum_already']);
  });

  it('confirms from the e-mail and gives the protocol number, once', async () => {
    await deliver();
    const mail = outbox.find((m) => m.to === email && m.subject.startsWith('Conferma'));
    const { id, token } = tokenOf(mail);
    expect(token).toBeTruthy();
    expect(error(await publicPost(`/${id}/confirm`, { token: 'y'.repeat(43) }))).toEqual([
      404,
      'mad_link_invalid',
    ]);
    const confirmed = await publicPost(`/${id}/confirm`, { token });
    expect(confirmed.statusCode).toBe(201);
    const receipt = confirmed.json();
    expect(receipt.protocolSignature).toMatch(/^\d{7}\/\d{4}$/);
    expect(receipt.retainUntil > todayInItaly()).toBe(true);
    expect((await publicPost(`/${id}/confirm`, { token })).json()).toEqual(receipt);
    await deliver();
    expect(outbox.some((m) => m.to === email && m.text.includes(receipt.protocolSignature))).toBe(
      true,
    );
  });

  it('the office finds it by classe di concorso; another school never does', async () => {
    const list = (await s.secretary.get('/mad/applications?post=A12')).json();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      state: 'active',
      familyName: 'Bianchi',
      posts: ['A-12', 'ADSS'],
      curriculum: { contentType: 'application/pdf' },
    });
    expect((await s.secretary.get('/mad/applications?post=CS')).json()).toEqual([]);
    expect((await other.secretary.get('/mad/applications')).json()).toEqual([]);
    expect(error(await s.teacher.client.get('/mad/applications'))[0]).toBe(403);
    const cv = await s.secretary.get(`/mad/applications/${list[0].id}/curriculum`);
    expect(cv.statusCode).toBe(200);
    expect(cv.rawPayload.equals(PDF)).toBe(true);
  });

  it('convokes by e-mail and records the answer once', async () => {
    const [a] = (await s.secretary.get('/mad/applications?post=A-12')).json();
    const body = {
      applicationIds: [a.id],
      post: 'A-12',
      weeklyMinutes: 18 * 60,
      startsOn: addDays(todayInItaly(), 2),
      endsOn: addDays(todayInItaly(), 30),
    };
    expect(error(await s.secretary.post('/mad/convocations', { ...body, post: 'CS' }))).toEqual([
      422,
      'post_not_offered',
    ]);
    const convoked = await s.secretary.post('/mad/convocations', body);
    expect(convoked.statusCode).toBe(201);
    const [convocationId] = convoked.json().ids;
    await deliver();
    expect(outbox.some((m) => m.to === email && m.subject.startsWith('Convocazione'))).toBe(true);
    const answer = { answer: 'accepted', note: 'Telefonata del mattino' };
    expect(
      (await s.secretary.post(`/mad/convocations/${convocationId}/answer`, answer)).statusCode,
    ).toBe(201);
    expect(
      error(await s.secretary.post(`/mad/convocations/${convocationId}/answer`, answer)),
    ).toEqual([422, 'already_answered']);
    const [after] = (await s.secretary.get('/mad/applications?post=A-12')).json();
    expect(after.convocations[0]).toMatchObject({ state: 'accepted', mail: 'sent' });
  });

  it('a new offer of the same person replaces the old one; past its time it is erased', async () => {
    const second = await publicPost('', { ...offer, posts: ['A-12'] });
    const { id, uploadKey } = second.json();
    await upload(id, uploadKey);
    await deliver();
    const mail = [...outbox].reverse().find((m) => m.subject.startsWith('Conferma'));
    expect((await publicPost(`/${id}/confirm`, tokenOf(mail))).statusCode).toBe(201);
    const all = (await s.secretary.get('/mad/applications?state=all')).json();
    expect(all.map((a: { state: string }) => a.state).sort()).toEqual(['active', 'superseded']);

    const later = new Date(Date.now() + 400 * 86_400_000);
    expect(
      (await eraseDueMad(app.db, h.app.get(STORAGE), { now: later, onlySchools: [s.schoolId] }))
        .erased,
    ).toBeGreaterThanOrEqual(2);
    const erased = (await s.secretary.get('/mad/applications?state=all')).json();
    for (const a of erased)
      expect(a).toMatchObject({ state: 'erased', familyName: '', email: '', curriculum: null });
    expect(erased[0].protocolSignature).toMatch(/^\d{7}\/\d{4}$/);
    expect(
      error(
        await s.secretary.post(`/mad/applications/${erased[0].id}/cancel`, { reason: 'Prova' }),
      ),
    ).toEqual([422, 'mad_erased']);
  });
});
