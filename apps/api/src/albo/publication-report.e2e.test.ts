import { publicNotices } from '@registro/db';
import { addDays, newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { todayInItaly } from '../common/access';

const HASH = 'ab'.repeat(32);

/** The referto di avvenuta pubblicazione, with dates and hash, at the end of the period. */
describe.skipIf(!HAS_TEST_DATABASE)('referto di avvenuta pubblicazione', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};
  const today = todayInItaly();

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    const principal = await addMember(s, 'principal', 'Dirigente');
    // Ended a week ago (written directly: the API publishes only from today on).
    const from = addDays(today, -21);
    ids.ended = newId('publicNotice');
    await h.owner.db.insert(publicNotices).values({
      id: ids.ended,
      schoolId: s.schoolId,
      year: Number(from.slice(0, 4)),
      number: 1,
      registeredAt: new Date(`${from}T10:00:00Z`),
      publishedBy: principal.userId,
      kind: 'ranking',
      subject: 'Graduatoria di istituto del personale ATA',
      publishedFrom: from,
      publishedUntil: addDays(from, 14),
      documentSha256: HASH,
    });
    ids.current = await created(
      s.secretary.post('/albo/notices', {
        kind: 'decree',
        subject: 'Decreto di nomina della commissione elettorale',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('attests an ended publication with its dates and hash', async () => {
    const report = (await s.secretary.get(`/albo/notices/${ids.ended}/report`)).json();
    expect(report).toMatchObject({
      noticeId: ids.ended,
      days: 15,
      documentSha256: HASH,
      issuedOn: today,
      publishedFrom: addDays(today, -21),
      publishedUntil: addDays(today, -7),
    });
    expect(report.statement).toContain('Istituto di prova');
    expect(report.statement).toContain(HASH);
  });

  it('refuses it while the act is still on the albo', async () => {
    expect(error(await s.secretary.get(`/albo/notices/${ids.current}/report`))).toEqual([
      422,
      'publication_not_ended',
    ]);
  });
});
