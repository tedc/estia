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

const STRIKE_DAY = '2026-10-26'; // a Monday

/** From the strike declarations, the families of the classes touched learn the hours at risk. */
describe.skipIf(!HAS_TEST_DATABASE)('strike: hours not guaranteed told to the families', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Client;
  let strike: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = (await addMember(s, 'principal', 'Dirigente Neri')).client;
    const [art] = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    const maths = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.otherClassId,
        subjectId: s.otherSubjectId,
      }),
    );
    for (const [teachingId, slot] of [
      [art.id, 3],
      [art.id, 1],
      [maths, 2],
    ])
      await created(
        s.secretary.post('/timetable-entries', {
          teachingId,
          weekday: 1,
          slot,
          validFrom: '2026-09-14',
        }),
      );
    const draft = await created(
      s.secretary.post('/circulars', {
        title: 'Sciopero del 26 ottobre',
        body: 'Comparto istruzione: dichiarazione di adesione.',
        audience: { scope: 'school', roles: ['teacher'] },
        adhesion: { kind: 'strike' },
      }),
    );
    strike = (await principal.post(`/circulars/${draft}/publish`, {})).json().id;
    await created(s.teacher.client.post(`/communications/${strike}/adhesion`, { choice: 'join' }));
    await created(
      s.otherTeacher.client.post(`/communications/${strike}/adhesion`, { choice: 'not_join' }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('publishes to the families of the class touched the hours not guaranteed', async () => {
    expect(
      error(
        await s.secretary.post(`/communications/${strike}/strike-notice`, { date: STRIKE_DAY }),
      ),
    ).toEqual([403, expect.any(String)]);
    const result = (
      await principal.post(`/communications/${strike}/strike-notice`, { date: STRIKE_DAY })
    ).json();
    expect(result.notices).toEqual([
      expect.objectContaining({ classGroupId: s.classId, slots: [1, 3], recipientCount: 1 }),
    ]);
    const mine = (await s.parent.client.get('/me/communications')).json();
    const notice = mine.find((c: { id: string }) => c.id === result.notices[0].communicationId);
    expect(notice.body).toMatch(/4ª B.*1ª, 3ª/);
  });
});
