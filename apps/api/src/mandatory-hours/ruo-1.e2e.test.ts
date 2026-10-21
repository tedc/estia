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

// TASK RUO-1: togli lo skip e fallo passare.
// The PCTO referent sees the PCTO hours of every class, like the civics referent sees civic
// education (`civics.overview`): a new capability `pcto.overview` for `pcto_referent` only
// (packages/domain/src/permissions.ts), and a proposed overview `GET /pcto/overview?schoolYearId=`
// with, per class, students, hours done and hours required. Totals only: no tutor names.
// Permission tests that must stay green: apps/api/src/me/staff-roles.e2e.test.ts (capabilities
// of each role, exact lists), apps/api/src/mandatory-hours/mandatory-hours.e2e.test.ts
// (`not_your_class`, `role_required`), apps/api/src/people/grant-roles.e2e.test.ts.
describe.skip('the PCTO referent (RUO-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let referent: { userId: string; client: Client };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    referent = await addMember(s, 'pcto_referent', 'Prof.ssa Galli');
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

  it('has the capability, and nobody else does', async () => {
    expect((await referent.client.get('/me/permissions')).json().capabilities).toEqual([
      'staff.member',
      'pcto.overview',
    ]);
  });

  it('sees the PCTO hours of every class, and a teacher gets 403', async () => {
    const overview = (await referent.client.get(`/pcto/overview?schoolYearId=${s.yearId}`)).json();
    expect(overview).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          classGroupId: s.classId,
          className: '4ª B',
          students: 1,
          totalMinutes: 240,
        }),
        expect.objectContaining({ classGroupId: s.otherClassId, totalMinutes: 0 }),
      ]),
    );
    expect(JSON.stringify(overview)).not.toContain('Bianchi');
    expect((await referent.client.get(`/students/${s.studentId}/pcto`)).json().totalMinutes).toBe(
      240,
    );
    expect(error(await s.teacher.client.get(`/pcto/overview?schoolYearId=${s.yearId}`))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await s.parent.client.get(`/pcto/overview?schoolYearId=${s.yearId}`))).toEqual([
      403,
      'role_required',
    ]);
  });
});
