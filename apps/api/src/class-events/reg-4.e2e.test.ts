import { isoWeekday } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';

// TASK REG-4: togli lo skip e fallo passare
/**
 * A class assembly or a strike recorded for some hours takes those hours off the teacher's
 * cockpit (nothing to sign), like the hours of a field trip (`tripHoursOfClasses`). The other
 * hours stay; cancelling the annotation brings them back.
 */
describe.skipIf(!HAS_TEST_DATABASE)(
  'assemblies and strikes take hours off the cockpit (REG-4)',
  () => {
    let h: Harness;
    let s: SchoolFixture;
    const unsignedSlots = async () =>
      (await s.teacher.client.get(`/me/today?date=${DAY}`))
        .json()
        .unsignedHours.map((u: { slot: number }) => u.slot);

    beforeAll(async () => {
      h = await startHarness();
      s = await setUpSchool(h);
      const posts = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
      for (const slot of [2, 3, 4, 5])
        await created(
          s.secretary.post('/timetable-entries', {
            teachingId: posts[0].id,
            weekday: isoWeekday(DAY),
            slot,
            validFrom: '2026-09-14',
          }),
        );
    });

    afterAll(async () => {
      await h?.close();
    });

    it.skip('removes the 3rd and 4th hour of a class assembly, keeps the others', async () => {
      expect(await unsignedSlots()).toEqual([2, 3, 4, 5]);
      const assembly = await created(
        s.teacher.client.post('/class-events', {
          classGroupId: s.classId,
          date: DAY,
          kind: 'class_assembly',
          fromSlot: 3,
          toSlot: 4,
        }),
      );
      expect(await unsignedSlots()).toEqual([2, 5]);
      await created(
        s.teacher.client.post(`/class-events/${assembly}/cancel`, { reason: 'Rinviata' }),
      );
      expect(await unsignedSlots()).toEqual([2, 3, 4, 5]);
    });

    it.skip('removes the hours of a strike recorded for the class', async () => {
      await created(
        s.teacher.client.post('/class-events', {
          classGroupId: s.classId,
          date: DAY,
          kind: 'strike',
          fromSlot: 5,
          toSlot: 5,
        }),
      );
      expect(await unsignedSlots()).toEqual([2, 3, 4]);
    });
  },
);
