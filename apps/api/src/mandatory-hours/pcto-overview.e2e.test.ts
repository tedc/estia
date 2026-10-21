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

/** The PCTO referent sees the hours of every class; any other teacher does not. */
describe.skipIf(!HAS_TEST_DATABASE)('PCTO referent overview', () => {
  let h: Harness;
  let s: SchoolFixture;
  let referent: Client;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    referent = (await addMember(s, 'pcto_referent', 'Prof.ssa Galli')).client;
    await created(
      s.teacher.client.post('/pcto-activities', {
        studentId: s.studentId,
        schoolYearId: s.yearId,
        activity: 'Reception in hotel',
        startsOn: '2026-10-05',
        endsOn: '2026-10-09',
        hours: 4,
        tutorName: 'Mario Bianchi (struttura ospitante)',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lists every class with each student’s PCTO hours', async () => {
    const overview = (await referent.get('/pcto-overview')).json();
    expect(overview.schoolYearId).toBe(s.yearId);
    expect(overview.classes.map((c: { className: string }) => c.className)).toEqual([
      '4ª B',
      '5ª A',
    ]);
    expect(overview.classes[0].students).toEqual([
      { studentId: s.studentId, studentName: 'Verdi Giulia', totalMinutes: 240 },
    ]);
  });

  it('refuses a teacher who is not the referent', async () => {
    expect(error(await s.teacher.client.get('/pcto-overview'))).toEqual([
      403,
      'pcto_referent_required',
    ]);
  });
});
