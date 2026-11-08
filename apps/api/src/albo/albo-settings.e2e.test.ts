import { auditLog } from '@registro/db';
import { addDays } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';
import { todayInItaly } from '../common/access';

const DEFAULT = {
  decree: 15,
  deliberation: 15,
  call: 15,
  ranking: 15,
  award: 15,
  other: 15,
};

/** The days of publication by kind are the school's choice (CONF-7), 15 to start with. */
describe.skipIf(!HAS_TEST_DATABASE)('albo days by kind, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const today = todayInItaly();

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts from fifteen days for every kind, read by the staff', async () => {
    expect((await s.secretary.get('/school/albo-settings')).json()).toEqual({
      daysByKind: DEFAULT,
    });
  });

  it('is changed only by the presidenza, every kind given, within a year', async () => {
    const body = { daysByKind: { ...DEFAULT, call: 30 } };
    expect(error(await s.secretary.post('/school/albo-settings', body))[0]).toBe(403);
    expect(
      error(await principal.client.post('/school/albo-settings', { daysByKind: { call: 30 } })),
    ).toEqual([400, 'validation_failed']);
    expect(
      error(
        await principal.client.post('/school/albo-settings', {
          daysByKind: { ...DEFAULT, call: 400 },
        }),
      ),
    ).toEqual([400, 'validation_failed']);
  });

  it('publishes an act for the days of its kind, unless the publisher says otherwise', async () => {
    const body = { daysByKind: { ...DEFAULT, call: 30, ranking: 10 } };
    await created(principal.client.post('/school/albo-settings', body));
    expect((await s.secretary.get('/school/albo-settings')).json()).toEqual(body);

    const call = (
      await s.secretary.post('/albo/notices', { kind: 'call', subject: 'Avviso di selezione' })
    ).json();
    expect(call.publishedUntil).toBe(addDays(today, 29));
    const ranking = (
      await s.secretary.post('/albo/notices', { kind: 'ranking', subject: 'Graduatoria interna' })
    ).json();
    expect(ranking.publishedUntil).toBe(addDays(today, 9));
    const decree = (
      await s.secretary.post('/albo/notices', { kind: 'decree', subject: 'Decreto di nomina' })
    ).json();
    expect(decree.publishedUntil).toBe(addDays(today, 14));
    const asked = (
      await s.secretary.post('/albo/notices', {
        kind: 'call',
        subject: 'Avviso breve',
        days: 5,
      })
    ).json();
    expect(asked.publishedUntil).toBe(addDays(today, 4));

    const audit = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.targetId, s.schoolId), eq(auditLog.action, 'school.albo_settings')));
    expect(audit).toHaveLength(1);
    expect(audit[0]?.details).toMatchObject(body);
  });
});
