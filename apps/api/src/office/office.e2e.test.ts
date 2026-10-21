import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** The office's day in one call: what is missing for the register to work. */
describe.skipIf(!HAS_TEST_DATABASE)('office today, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let absence: string;
  let neverIn: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    const [post] = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    // Wednesdays, second hour: on Wednesday 21 October nobody signs it.
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: post.id,
        weekday: 3,
        slot: 2,
        validFrom: '2026-09-01',
      }),
    );
    absence = await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: '2026-10-12',
        kind: 'absence',
      }),
    );
    // A parent added by the office who never signed in.
    const added = await s.secretary.post('/members', {
      email: 'papa.mai.entrato@example.test',
      displayName: 'Papà Mai Entrato',
      role: 'guardian',
    });
    neverIn = added.json().userId;
  });

  afterAll(async () => {
    await h?.close();
  });

  it('gathers unsigned hours, late justifications, first accesses and coordinators', async () => {
    const day = (await s.secretary.get('/office/today?date=2026-10-22')).json();
    expect(day.unsignedYesterday).toEqual({
      date: '2026-10-21',
      classes: [{ classGroupId: s.classId, className: '4ª B', expected: 1, signed: 0 }],
    });
    expect(day.lateJustifications).toEqual([
      expect.objectContaining({
        attendanceEventId: absence,
        studentId: s.studentId,
        classGroupId: s.classId,
        days: 10,
      }),
    ]);
    const firstAccess = day.guardiansWithoutFirstAccess.map((g: { userId: string }) => g.userId);
    expect(firstAccess).toContain(neverIn);
    // The mother signed in with SPID (the fixture opens her session).
    expect(firstAccess).not.toContain(s.parent.userId);
    expect(day.classesWithoutCoordinator.map((c: { className: string }) => c.className)).toEqual([
      '4ª B',
      '5ª A',
    ]);
    // Within the days allowed, nothing is late.
    const patient = (
      await s.secretary.get('/office/today?date=2026-10-22&olderThanDays=20')
    ).json();
    expect(patient.lateJustifications).toEqual([]);
  });

  it('is for the office', async () => {
    expect(error(await s.teacher.client.get('/office/today'))).toEqual([403, 'role_required']);
    expect(error(await s.parent.client.get('/office/today'))).toEqual([403, 'role_required']);
  });
});
