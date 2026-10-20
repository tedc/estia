import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';

/** Out of the room for a school activity, yet present: the roll call of the hour shows it. */
describe.skipIf(!HAS_TEST_DATABASE)('out of class and roll call, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};
  const away = (extra: Record<string, unknown> = {}) => ({
    studentId: s.studentId,
    date: DAY,
    fromSlot: 2,
    toSlot: 3,
    kind: 'pcto',
    ...extra,
  });
  const statuses = async (slot: number, date = DAY) =>
    (await s.teacher.client.get(`/classes/${s.classId}/roll-call?date=${date}&slot=${slot}`))
      .json()
      .students.map((x: { familyName: string; status: string; activity: string | null }) => [
        x.familyName,
        x.status,
        x.activity,
      ]);

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    ids.other = await created(
      s.secretary.post('/students', {
        givenName: 'Luca',
        familyName: 'Bruni',
        birthDate: '2010-07-01',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.other,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('records an activity out of class, for the class staff only', async () => {
    ids.pcto = await created(s.teacher.client.post('/out-of-class', away()));
    expect(error(await s.parent.client.post('/out-of-class', away()))).toEqual([
      403,
      'not_your_class',
    ]);
    expect(error(await s.teacher.client.post('/out-of-class', away({ kind: 'other' })))).toEqual([
      400,
      'validation_failed',
    ]);
    const list = (
      await s.teacher.client.get(`/classes/${s.classId}/out-of-class?from=${DAY}&to=${DAY}`)
    ).json();
    expect(list).toMatchObject([{ id: ids.pcto, kind: 'pcto', fromSlot: 2, toSlot: 3 }]);
  });

  it('shows the roll call of each hour', async () => {
    await created(
      s.teacher.client.post('/attendance-events', {
        studentId: ids.other,
        date: DAY,
        kind: 'late_entry',
        slot: 2,
        minutes: 60,
      }),
    );
    expect(await statuses(1)).toEqual([
      ['Bruni', 'not_yet_entered', null],
      ['Verdi', 'present', null],
    ]);
    expect(await statuses(2)).toEqual([
      ['Bruni', 'present', null],
      ['Verdi', 'out_of_class', 'pcto'],
    ]);
    expect(
      error(await s.otherTeacher.client.get(`/classes/${s.classId}/roll-call?slot=1`)),
    ).toEqual([403, 'not_your_class']);
    expect(
      error(await s.teacher.client.get(`/classes/${s.classId}/roll-call?date=${DAY}&slot=13`)),
    ).toEqual([400, 'validation_failed']);
  });

  it('keeps the student present: no hourly absence, no minutes lost', async () => {
    expect(
      error(
        await s.teacher.client.post('/attendance-events', {
          studentId: s.studentId,
          date: DAY,
          kind: 'hourly_absence',
          slot: 3,
          minutes: 60,
        }),
      ),
    ).toEqual([422, 'student_out_of_class']);
    const overview = (await s.teacher.client.get(`/students/${s.studentId}/overview`)).json();
    expect(overview.validity.countedAbsentMinutes).toBe(0);
  });

  it('refuses an activity for an absent student, and cancels one', async () => {
    await created(
      s.teacher.client.post('/attendance-events', {
        studentId: ids.other,
        date: '2026-10-22',
        kind: 'absence',
      }),
    );
    expect(
      error(
        await s.teacher.client.post(
          '/out-of-class',
          away({ studentId: ids.other, date: '2026-10-22', kind: 'help_desk' }),
        ),
      ),
    ).toEqual([422, 'student_absent']);
    await created(
      s.teacher.client.post(`/out-of-class/${ids.pcto}/cancel`, { reason: 'annullato' }),
    );
    expect(await statuses(2)).toEqual([
      ['Bruni', 'present', null],
      ['Verdi', 'present', null],
    ]);
  });
});
