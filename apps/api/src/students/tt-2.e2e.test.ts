import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

// The class has 990 hours a year; the student has a reduced timetable of 600.
const CLASS_MINUTES = 990 * 60;
const PERSONAL_MINUTES = 600 * 60;

// TASK TT-2: togli lo skip e fallo passare
/**
 * A student with a reduced timetable (or an exemption from some hours) has their own monte ore
 * for the year (`POST /students/:id/annual-minutes`, by the administration, with the reason and the
 * act that decided it): the absence limit of the year (a quarter, DPR 122/2009 art. 14 c. 7) is
 * computed on it. Which exemptions reduce the monte ore by law stays a «Da verificare» decision.
 */
describe.skipIf(!HAS_TEST_DATABASE)('personal monte ore of a student (TT-2)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Awaited<ReturnType<typeof addMember>>;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h, { annualMinutes: CLASS_MINUTES });
    principal = await addMember(s, 'principal', 'Dirigente');
  });

  afterAll(async () => {
    await h?.close();
  });

  const validity = async () =>
    (await s.teacher.client.get(`/students/${s.studentId}/overview`)).json().validity;

  it.skip('uses the class monte ore until the student has their own', async () => {
    expect((await validity()).allowedAbsentMinutes).toBe(CLASS_MINUTES / 4);
  });

  it.skip('computes the limit on the personal monte ore, set by the administration', async () => {
    const body = {
      schoolYearId: s.yearId,
      annualMinutes: PERSONAL_MINUTES,
      reason: 'reduced_timetable',
      reference: 'Delibera del consiglio di classe n. 3 del 10/10/2026',
    };
    expect(
      error(await s.teacher.client.post(`/students/${s.studentId}/annual-minutes`, body)),
    ).toEqual([403, 'role_required']);
    await created(principal.client.post(`/students/${s.studentId}/annual-minutes`, body));
    const own = await validity();
    expect(own).toMatchObject({ allowedAbsentMinutes: PERSONAL_MINUTES / 4 });
    // A personal monte ore never exceeds the class one.
    expect(
      error(
        await principal.client.post(`/students/${s.studentId}/annual-minutes`, {
          ...body,
          annualMinutes: CLASS_MINUTES + 60,
        }),
      ),
    ).toEqual([400, 'above_class_minutes']);
  });
});
