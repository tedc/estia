import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

// The class has 990 hours a year; the student has a reduced timetable of 600.
const CLASS_MINUTES = 990 * 60;
const PERSONAL_MINUTES = 600 * 60;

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

  const body = {
    get schoolYearId() {
      return s.yearId;
    },
    annualMinutes: PERSONAL_MINUTES,
    reason: 'reduced_timetable',
    reference: 'Delibera del consiglio di classe n. 3 del 10/10/2026',
  };
  const path = () => `/students/${s.studentId}/annual-minutes`;

  it('uses the class monte ore until the student has their own', async () => {
    expect(await validity()).toMatchObject({
      allowedAbsentMinutes: CLASS_MINUTES / 4,
      annualMinutes: CLASS_MINUTES,
      annualMinutesSource: 'class',
    });
  });

  it('computes the limit on the personal monte ore, set by the administration', async () => {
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
    expect(own).toMatchObject({ annualMinutesSource: 'personal', annualMinutes: PERSONAL_MINUTES });
  });

  it('lists the entries to the administration only, and a change is a new entry', async () => {
    expect(error(await s.teacher.client.get(path()))).toEqual([403, 'role_required']);
    await created(principal.client.post(path(), { ...body, annualMinutes: 700 * 60 }));
    const entries = (await principal.client.get(path())).json();
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ annualMinutes: 700 * 60, inForce: true });
    expect(entries[1]).toMatchObject({ annualMinutes: PERSONAL_MINUTES, inForce: false });
    expect((await validity()).allowedAbsentMinutes).toBe((700 * 60) / 4);
  });

  it('cancels a mistaken entry with a reason: the previous one applies again', async () => {
    const [latest] = (await principal.client.get(path())).json();
    const cancel = `${path()}/${latest.id}/cancel`;
    expect(error(await s.teacher.client.post(cancel, { reason: 'Errore di battitura' }))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      (await principal.client.post(cancel, { reason: 'Errore di battitura' })).statusCode,
    ).toBe(201);
    expect(error(await principal.client.post(cancel, { reason: 'Di nuovo' }))).toEqual([
      422,
      'already_cancelled',
    ]);
    expect((await validity()).allowedAbsentMinutes).toBe(PERSONAL_MINUTES / 4);
  });

  it("follows the school's choice of reasons and of the act", async () => {
    expect((await principal.client.get('/school/personal-minutes-settings')).json()).toEqual({
      reasons: ['reduced_timetable', 'religion_opt_out', 'exemption', 'other'],
      referenceRequired: true,
    });
    expect(error(await principal.client.post(path(), { ...body, reference: null }))).toEqual([
      400,
      'reference_required',
    ]);
    expect(
      error(
        await s.teacher.client.post('/school/personal-minutes-settings', {
          reasons: ['reduced_timetable'],
          referenceRequired: false,
        }),
      ),
    ).toEqual([403, 'role_required']);
    expect(
      (
        await principal.client.post('/school/personal-minutes-settings', {
          reasons: ['reduced_timetable'],
          referenceRequired: false,
        })
      ).statusCode,
    ).toBe(201);
    expect(
      error(await principal.client.post(path(), { ...body, reason: 'religion_opt_out' })),
    ).toEqual([400, 'reason_not_allowed']);
    await created(principal.client.post(path(), { ...body, reference: null }));
  });

  it('measures the share of absences in the class statistics on the personal monte ore', async () => {
    await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: '2026-10-20',
        kind: 'late_entry',
        minutes: 600,
      }),
    );
    const attendance = (
      await s.teacher.client.get(`/classes/${s.classId}/statistics/attendance`)
    ).json();
    expect(attendance.annualMinutes).toBe(CLASS_MINUTES);
    // 10 hours of 600 (0.017), not of the class's 990 (0.010).
    expect(attendance.students[0]).toMatchObject({
      countedAbsentMinutes: 600,
      allowedAbsentMinutes: PERSONAL_MINUTES / 4,
      share: 0.017,
    });
  });
});
