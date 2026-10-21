import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';

/** The evacuation of a whole plesso: every class, with who is away from it and why. */
describe.skipIf(!HAS_TEST_DATABASE)('evacuation list of a plesso or of the school', () => {
  let h: Harness;
  let s: SchoolFixture;
  let campusId: string;
  let classC: string;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    for (const [slot, startsAt, endsAt] of [
      [1, '08:00', '08:55'],
      [2, '08:55', '09:50'],
      [3, '10:00', '10:55'],
    ] as const)
      await created(
        s.secretary.post('/slot-times', { slot, startsAt, endsAt, validFrom: '2026-09-14' }),
      );
    campusId = await created(s.secretary.post('/campuses', { name: 'Sede di via Roma' }));
    classC = await created(
      s.secretary.post('/classes', { schoolYearId: s.yearId, level: 3, section: 'C', campusId }),
    );
    for (const familyName of ['Bruni', 'Neri', 'Rossi']) {
      ids[familyName] = await created(
        s.secretary.post('/students', {
          givenName: 'Studente',
          familyName,
          birthDate: '2011-01-01',
        }),
      );
      await created(
        s.secretary.post('/enrollments', {
          studentId: ids[familyName],
          classGroupId: classC,
          startsOn: '2026-09-15',
        }),
      );
    }
    await created(
      s.secretary.post('/attendance-events', {
        studentId: ids.Neri,
        date: DAY,
        kind: 'early_exit',
        clockTime: '09:00',
        minutes: 120,
      }),
    );
    await created(
      s.secretary.post('/out-of-class', {
        studentId: ids.Rossi,
        date: DAY,
        fromSlot: 3,
        toSlot: 3,
        kind: 'pcto',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lists every class of the plesso at a moment, with who is away and why', async () => {
    const site = (
      await s.secretary.get(`/campuses/${campusId}/evacuation-list?date=${DAY}&time=10:30`)
    ).json();
    expect(site).toMatchObject({ campusId, date: DAY, slot: 3, time: '10:30' });
    expect(site.classes.map((c: { classGroupId: string }) => c.classGroupId)).toEqual([classC]);
    const [c] = site.classes;
    expect(c.expected.map((p: { familyName: string }) => p.familyName)).toEqual(['Bruni']);
    expect(
      c.away.map((p: { familyName: string; status: string }) => [p.familyName, p.status]).sort(),
    ).toEqual([
      ['Neri', 'exited'],
      ['Rossi', 'out_of_class'],
    ]);
  });

  it('lists the whole school too, only for the administration', async () => {
    const school = (await s.secretary.get(`/evacuation-list?date=${DAY}&slot=3`)).json();
    expect(school.campusId).toBeNull();
    expect(school.classes.map((c: { classGroupId: string }) => c.classGroupId)).toEqual(
      expect.arrayContaining([s.classId, s.otherClassId, classC]),
    );
    expect(
      error(await s.teacher.client.get(`/campuses/${campusId}/evacuation-list?date=${DAY}&slot=3`)),
    ).toEqual([403, expect.any(String)]);
  });
});
