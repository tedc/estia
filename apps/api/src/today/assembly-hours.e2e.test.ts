import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, type SchoolFixture, setUpSchool } from '../../test/school';

const MONDAY = '2026-10-19';

/** A class assembly or a strike in the class register: those hours are not asked for a signature. */
describe.skipIf(!HAS_TEST_DATABASE)('assemblies and strikes in the teacher cockpit', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    const [art] = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    for (const slot of [2, 3, 4, 5])
      await created(
        s.secretary.post('/timetable-entries', {
          teachingId: art.id,
          weekday: 1,
          slot,
          validFrom: '2026-09-14',
        }),
      );
  });

  afterAll(async () => {
    await h?.close();
  });

  const slots = async () =>
    (await s.teacher.client.get(`/me/today?date=${MONDAY}`))
      .json()
      .unsignedHours.map((u: { slot: number }) => u.slot);

  it('drops the hours of a class assembly from the 3rd to the 4th', async () => {
    expect(await slots()).toEqual([2, 3, 4, 5]);
    const assembly = await created(
      s.teacher.client.post('/class-events', {
        classGroupId: s.classId,
        date: MONDAY,
        kind: 'class_assembly',
        fromSlot: 3,
        toSlot: 4,
      }),
    );
    expect(await slots()).toEqual([2, 5]);
    // Cancelled, the hours come back.
    await created(
      s.teacher.client.post(`/class-events/${assembly}/cancel`, { reason: 'rinviata' }),
    );
    expect(await slots()).toEqual([2, 3, 4, 5]);
  });

  it('drops the whole day of a strike', async () => {
    await created(
      s.teacher.client.post('/class-events', {
        classGroupId: s.classId,
        date: MONDAY,
        kind: 'strike',
      }),
    );
    expect(await slots()).toEqual([]);
  });
});
