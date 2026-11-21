import { utimes } from 'node:fs/promises';
import { join } from 'node:path';
import {
  auditLog,
  createDatabase,
  type DatabaseHandle,
  madApplications,
  notificationOutbox,
} from '@registro/db';
import { newId } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_URL, HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, type Client, error, setUpSchool } from '../../test/school';
import { STORAGE } from '../common/tokens';
import type { FileStorage } from '../storage/storage';
import { deliverMadMails, eraseDueMad, sweepOrphanMadCurricula } from '../worker/mad';
import type { MailMessage } from '../worker/smtp';

const SITE = 'https://www.istituto-di-prova.example';
const pdf = (kb = 1) =>
  Buffer.concat([
    Buffer.from('%PDF-1.4\n% curriculum di prova\n'),
    Buffer.alloc(Math.max(0, kb * 1024 - 40), 0x20),
    Buffer.from('\n%%EOF\n'),
  ]);

function taxCode(): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const pick = () => letters[Math.floor(Math.random() * letters.length)];
  return `${Array.from({ length: 6 }, pick).join('')}90A41H501${pick()}`;
}

/**
 * The public MAD form after the security audit of 20/11 (SEC-12): the bytes of a curriculum go
 * with the offer, a curriculum not confirmed is in quarantine and does not stay, another address
 * with the same codice fiscale replaces nothing, and the school's daily caps hold.
 */
describe.skipIf(!HAS_TEST_DATABASE)('public MAD form: files, duplicates, caps', () => {
  let h: Harness;
  let app: DatabaseHandle;
  let storage: FileStorage;
  const outbox: MailMessage[] = [];
  const mailer = async (m: MailMessage) => {
    outbox.push(m);
  };

  beforeAll(async () => {
    h = await startHarness();
    app = createDatabase(APP_URL as string);
    storage = h.app.get(STORAGE);
  });

  afterAll(async () => {
    await app?.close();
    await h?.close();
  });

  /** A school with the form open, and the helpers of its public form. */
  async function openSchool(limits?: Record<string, number>) {
    const s = await setUpSchool(h);
    const principal: Client = (await addMember(s, 'principal', 'Dirigente')).client;
    const { defaults, ...settings } = (await principal.get('/school/mad-settings')).json();
    expect(settings.limits).toEqual(defaults.limits);
    const saved = await principal.post('/school/mad-settings', {
      ...settings,
      open: true,
      ...(limits ? { limits: { ...settings.limits, ...limits } } : {}),
    });
    expect(saved.statusCode).toBe(201);
    const base = `/public/schools/TEST${s.schoolId.slice(-8)}/mad`;
    const post = (url: string, payload: unknown) =>
      h.app.inject({
        method: 'POST',
        url: `${base}${url}`,
        headers: { origin: SITE, 'content-type': 'application/json' },
        payload: payload as object,
      });
    const offer = (over: Record<string, unknown> = {}) => ({
      familyName: 'Bianchi',
      givenName: 'Anna',
      taxCode: taxCode(),
      birthDate: '1990-01-01',
      email: `mad-${newId('user')}@example.test`,
      posts: ['A-12'],
      qualifications: 'Laurea magistrale in Lettere moderne',
      declarationAccepted: true,
      privacyAccepted: true,
      ...over,
    });
    const submit = async (over: Record<string, unknown> = {}) => {
      const body = offer(over);
      const r = await post('', body);
      return { r, body, ...(r.statusCode === 201 ? r.json() : {}) };
    };
    const upload = (id: string, key: string, bytes = pdf()) =>
      h.app.inject({
        method: 'POST',
        url: `${base}/${id}/curriculum?key=${key}&filename=cv.pdf`,
        headers: { origin: SITE, 'content-type': 'application/octet-stream' },
        payload: bytes,
      });
    const confirm = async (id: string) => {
      await deliverMadMails(app.db, mailer, SITE, { onlySchools: [s.schoolId] });
      const mail = [...outbox].reverse().find((m) => m.text.includes(`d=${id}&`));
      const token = /[?&]t=([A-Za-z0-9_-]+)/.exec(mail?.text ?? '')?.[1];
      return post(`/${id}/confirm`, { token });
    };
    const row = async (id: string) =>
      (await h.owner.db.select().from(madApplications).where(eq(madApplications.id, id)))[0];
    return { s, principal, base, submit, upload, confirm, row };
  }

  it('erasing an offer deletes its curriculum from the storage, and says so', async () => {
    const f = await openSchool();
    const { id, uploadKey } = await f.submit();
    expect((await f.upload(id, uploadKey)).statusCode).toBe(201);
    expect((await f.confirm(id)).statusCode).toBe(201);
    const key = (await f.row(id))?.cvStorageKey as string;
    expect((await storage.get(key)).length).toBeGreaterThan(0);

    const later = new Date(Date.now() + 400 * 86_400_000);
    expect(
      (await eraseDueMad(app.db, storage, { now: later, onlySchools: [f.s.schoolId] })).erased,
    ).toBe(1);
    await expect(storage.get(key)).rejects.toThrow();
    const [line] = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'mad.erase'), eq(auditLog.targetId, id)));
    expect(line?.details).toMatchObject({ curriculum: { storageKey: key, deleted: true } });
  });

  it('a curriculum not confirmed is in quarantine and goes with the lapsed offer', async () => {
    const f = await openSchool();
    const { id, uploadKey } = await f.submit();
    expect((await f.upload(id, uploadKey)).statusCode).toBe(201);
    expect(error(await f.s.secretary.get(`/mad/applications/${id}/curriculum`))).toEqual([
      422,
      'mad_curriculum_quarantined',
    ]);
    const key = (await f.row(id))?.cvStorageKey as string;
    const afterDeadline = new Date(Date.now() + 49 * 3_600_000);
    await eraseDueMad(app.db, storage, { now: afterDeadline, onlySchools: [f.s.schoolId] });
    await expect(storage.get(key)).rejects.toThrow();
    expect(await storage.list(`${f.s.schoolId}/mad_`)).toEqual([]);
  });

  it('two uploads at once keep one file, never an orphan', async () => {
    const f = await openSchool();
    const { id, uploadKey } = await f.submit();
    const answers = await Promise.all([f.upload(id, uploadKey), f.upload(id, uploadKey)]);
    expect(answers.map((a) => a.statusCode).sort()).toEqual([201, 422]);
    const files = await storage.list(`${f.s.schoolId}/mad_`);
    expect(files.map((o) => o.key)).toEqual([(await f.row(id))?.cvStorageKey]);
  });

  it('another e-mail with the same codice fiscale replaces nothing; the first address is told', async () => {
    const f = await openSchool();
    const cf = taxCode();
    const first = await f.submit({ taxCode: cf });
    await f.upload(first.id, first.uploadKey);
    expect((await f.confirm(first.id)).statusCode).toBe(201);
    const other = await f.submit({ taxCode: cf, givenName: 'Altra' });
    await f.upload(other.id, other.uploadKey);
    expect((await f.confirm(other.id)).statusCode).toBe(201);

    const active = (await f.s.secretary.get('/mad/applications')).json();
    expect(active.map((a: { id: string }) => a.id).sort()).toEqual([first.id, other.id].sort());
    expect(active.every((a: { duplicateTaxCode: boolean }) => a.duplicateTaxCode)).toBe(true);
    await deliverMadMails(app.db, mailer, SITE, { onlySchools: [f.s.schoolId] });
    const notice = outbox.find(
      (m) => m.to === first.body.email && m.subject.includes('codice fiscale'),
    );
    expect(notice?.text).not.toContain(other.body.email);
    expect(
      outbox.some((m) => m.to === other.body.email && m.subject.includes('codice fiscale')),
    ).toBe(false);

    // The same address again: that one replaces its own earlier offer, as before.
    const again = await f.submit({ taxCode: cf, email: first.body.email });
    await f.upload(again.id, again.uploadKey);
    expect((await f.confirm(again.id)).statusCode).toBe(201);
    const all = (await f.s.secretary.get('/mad/applications?state=all')).json();
    const state = (id: string) => all.find((a: { id: string }) => a.id === id)?.state;
    expect([state(first.id), state(other.id), state(again.id)]).toEqual([
      'superseded',
      'active',
      'active',
    ]);
  });

  it('the earlier address is told once a day, however many addresses reuse its codice fiscale', async () => {
    const f = await openSchool();
    const cf = taxCode();
    const first = await f.submit({ taxCode: cf });
    await f.upload(first.id, first.uploadKey);
    expect((await f.confirm(first.id)).statusCode).toBe(201);
    for (const name of ['Seconda', 'Terza', 'Quarta']) {
      const other = await f.submit({ taxCode: cf, givenName: name });
      await f.upload(other.id, other.uploadKey);
      expect((await f.confirm(other.id)).statusCode).toBe(201);
    }
    await deliverMadMails(app.db, mailer, SITE, { onlySchools: [f.s.schoolId] });
    const notices = outbox.filter(
      (m) => m.to === first.body.email && m.subject.includes('codice fiscale'),
    );
    expect(notices).toHaveLength(1);
  });

  it('beyond the school’s daily caps the form refuses, and the office is told once', async () => {
    const f = await openSchool({ dailySubmissions: 2, dailyUploadKb: 30, curriculumMaxKb: 20 });
    const form = (await h.app.inject({ method: 'GET', url: f.base })).json();
    expect(form.maxCurriculumBytes).toBe(20 * 1024);
    const a = await f.submit();
    const b = await f.submit();
    expect(error((await f.submit()).r)).toEqual([429, 'mad_daily_limit']);
    expect(error((await f.submit()).r)).toEqual([429, 'mad_daily_limit']);

    // A curriculum above the school's size, then the bytes of the day.
    expect(error(await f.upload(a.id, a.uploadKey, pdf(21)))).toEqual([400, 'too_large']);
    expect((await f.upload(a.id, a.uploadKey, pdf(18))).statusCode).toBe(201);
    expect(error(await f.upload(b.id, b.uploadKey, pdf(18)))).toEqual([429, 'mad_daily_limit']);
    expect((await storage.list(`${f.s.schoolId}/mad_`)).length).toBe(1);

    const warnings = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.schoolId, f.s.schoolId), eq(auditLog.action, 'mad.daily_limit')));
    expect(warnings.map((w) => (w.details as { limit: string }).limit).sort()).toEqual([
      'submissions',
      'upload_bytes',
    ]);
    const told = await h.owner.db
      .select()
      .from(notificationOutbox)
      .where(
        and(
          eq(notificationOutbox.schoolId, f.s.schoolId),
          eq(notificationOutbox.kind, 'mad_limit'),
        ),
      );
    expect(told.length).toBeGreaterThan(0);
    expect(new Set(told.map((t) => t.targetId)).size).toBe(2);
  });

  it('beyond the daily protocol entries the confirmation waits for tomorrow', async () => {
    const f = await openSchool({ dailyProtocolEntries: 1 });
    const a = await f.submit();
    const b = await f.submit();
    await f.upload(a.id, a.uploadKey);
    await f.upload(b.id, b.uploadKey);
    expect((await f.confirm(a.id)).statusCode).toBe(201);
    expect(error(await f.confirm(b.id))).toEqual([429, 'mad_daily_limit']);
    expect((await f.row(b.id))?.confirmedAt).toBeNull();
    // The same link again for the confirmed one: the same receipt, no new entry counted.
    expect((await f.confirm(a.id)).statusCode).toBe(201);
  });

  it('refuses limits out of range, and keeps them when a client leaves them out', async () => {
    const f = await openSchool({ dailySubmissions: 7 });
    const {
      defaults: _d,
      limits: _l,
      ...settings
    } = (await f.principal.get('/school/mad-settings')).json();
    expect((await f.principal.post('/school/mad-settings', settings)).statusCode).toBe(201);
    expect((await f.principal.get('/school/mad-settings')).json().limits.dailySubmissions).toBe(7);
    expect(
      error(
        await f.principal.post('/school/mad-settings', {
          ...settings,
          limits: { ..._l, dailySubmissions: 0 },
        }),
      )[0],
    ).toBe(400);
  });

  it('sweeps the curricula nobody points to, older than an hour, school by school', async () => {
    const f = await openSchool();
    const { id, uploadKey } = await f.submit();
    await f.upload(id, uploadKey);
    const kept = (await f.row(id))?.cvStorageKey as string;
    // Left by an erasure before FUP-45: the row forgot it, the bytes stayed.
    const orphan = `${f.s.schoolId}/${newId('madApplication')}`;
    const fresh = `${f.s.schoolId}/${newId('madApplication')}`;
    const attachment = `${f.s.schoolId}/${newId('attachment')}`;
    for (const key of [orphan, fresh, attachment]) await storage.put(key, pdf(), 'application/pdf');
    const dir = (h.app.get(STORAGE) as unknown as { root: string }).root;
    const old = new Date(Date.now() - 2 * 3_600_000);
    for (const key of [orphan, kept, attachment]) await utimes(join(dir, key), old, old);

    const swept = await sweepOrphanMadCurricula(app.db, storage, { onlySchools: [f.s.schoolId] });
    expect(swept.deleted).toBe(1);
    await expect(storage.get(orphan)).rejects.toThrow();
    for (const key of [kept, fresh, attachment])
      expect((await storage.get(key)).length).toBeGreaterThan(0);
  });

  it('a storage failing midway keeps the audit of what the sweep did delete', async () => {
    const f = await openSchool();
    // The sweep visits only schools with an offer (`registro_schools_with_mad()`).
    await f.submit();
    const keys = [0, 1].map(() => `${f.s.schoolId}/${newId('madApplication')}`);
    for (const key of keys) await storage.put(key, pdf(), 'application/pdf');
    const dir = (h.app.get(STORAGE) as unknown as { root: string }).root;
    const old = new Date(Date.now() - 2 * 3_600_000);
    for (const key of keys) await utimes(join(dir, key), old, old);
    const [refused] = keys.slice().sort().reverse();
    const flaky: FileStorage = {
      put: (k, b, t) => storage.put(k, b, t),
      get: (k) => storage.get(k),
      list: (p) => storage.list(p),
      delete: (k) => (k === refused ? Promise.reject(new Error('down')) : storage.delete(k)),
    };
    const swept = await sweepOrphanMadCurricula(app.db, flaky, { onlySchools: [f.s.schoolId] });
    expect(swept.deleted).toBe(1);
    const [audit] = await h.owner.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.schoolId, f.s.schoolId),
          eq(auditLog.action, 'mad.curriculum_orphans_delete'),
        ),
      );
    expect((audit?.details as { storageKeys?: string[] } | undefined)?.storageKeys).toEqual(
      keys.filter((k) => k !== refused),
    );
    expect((await storage.get(refused as string)).length).toBeGreaterThan(0);
  });
});
