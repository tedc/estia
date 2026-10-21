import { createHash } from 'node:crypto';
import { publicNotices } from '@registro/db';
import { addDays, newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';
import { todayInItaly } from '../common/access';

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');
const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');

// TASK ALBO-3: togli lo skip e fallo passare.
// The referto di avvenuta pubblicazione: once its period ends, an act of the albo has a report with
// its number, the dates it stayed published, the fingerprint of the document and the fingerprint
// of the report itself (like the daily register of the protocol, `src/protocol/register.ts`).
describe.skip('report of publication of an albo act (ALBO-3)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const today = todayInItaly();

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    // An act whose fifteen days ended last week.
    const from = addDays(today, -22);
    ids.ended = newId('publicNotice');
    await h.owner.db.insert(publicNotices).values({
      id: ids.ended,
      schoolId: s.schoolId,
      year: Number(from.slice(0, 4)),
      number: 1,
      registeredAt: new Date(`${from}T10:00:00Z`),
      publishedBy: principal.userId,
      kind: 'decree',
      subject: 'Decreto di nomina della commissione',
      publishedFrom: from,
      publishedUntil: addDays(from, 14),
      documentSha256: sha256(PDF),
    });
    ids.current = await created(
      s.secretary.post('/albo/notices', { kind: 'call', subject: 'Avviso di selezione' }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('gives the report of an act at the end of its period, with dates and fingerprints', async () => {
    expect(error(await s.teacher.client.get(`/albo/notices/${ids.ended}/report`))).toEqual([
      403,
      'albo_access_required',
    ]);
    expect(error(await s.secretary.get(`/albo/notices/${ids.current}/report`))).toEqual([
      422,
      'publication_not_ended',
    ]);
    const report = await s.secretary.get(`/albo/notices/${ids.ended}/report`);
    expect(report.statusCode).toBe(200);
    expect(report.json()).toMatchObject({
      noticeId: ids.ended,
      signature: expect.stringMatching(/^1\/\d{4}$/),
      publishedFrom: addDays(today, -22),
      publishedUntil: addDays(today, -8),
      documentSha256: sha256(PDF),
      // Who certifies: the person responsible for the albo, by name.
      certifiedByName: expect.any(String),
      sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    // The same report every time: it is a document, not a page that changes.
    const again = (await s.secretary.get(`/albo/notices/${ids.ended}/report`)).json();
    expect(again.sha256).toBe(report.json().sha256);
  });
});
