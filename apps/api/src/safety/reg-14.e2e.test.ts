import { isoWeekday } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';

// TASK REG-14: togli lo skip e fallo passare
/**
 * The evacuation list of a whole campus (`GET /campuses/:id/evacuation-list`) or of the school
 * (`GET /evacuation-list`) at a moment: one block per class, built like the class list
 * (`classes/:id/evacuation-list`), with who is out of class or has left under `away`. For the
 * presidenza and the staff in charge of safety; health notes never in it.
 */
describe.skipIf(!HAS_TEST_DATABASE)('evacuation list of a campus (REG-14)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let vicePrincipal: Awaited<ReturnType<typeof addMember>>;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    vicePrincipal = await addMember(s, 'vice_principal', 'Vicepreside');
    ids.campus = await created(s.secretary.post('/campuses', { name: 'Plesso di via Verdi' }));
    ids.campusClass = await created(
      s.secretary.post('/classes', {
        schoolYearId: s.yearId,
        level: 2,
        section: 'V',
        campusId: ids.campus,
      }),
    );
    await created(
      s.secretary.post('/slot-times', {
        slot: 1,
        startsAt: '08:00',
        endsAt: '09:00',
        validFrom: '2026-09-14',
      }),
    );
    const post = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.teacher.userId,
        classGroupId: ids.campusClass,
        subjectId: s.subjectId,
      }),
    );
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: post,
        weekday: isoWeekday(DAY),
        slot: 1,
        validFrom: '2026-09-14',
      }),
    );
    for (const familyName of ['Bruni', 'Neri']) {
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
          classGroupId: ids.campusClass,
          startsOn: '2026-09-15',
        }),
      );
    }
    await created(
      s.teacher.client.post('/out-of-class', {
        studentId: ids.Neri,
        date: DAY,
        fromSlot: 1,
        toSlot: 1,
        kind: 'pcto',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it.skip('lists every class of the campus at a moment, with who is away in its place', async () => {
    const list = (
      await vicePrincipal.client.get(
        `/campuses/${ids.campus}/evacuation-list?date=${DAY}&time=08:30`,
      )
    ).json();
    expect(list).toMatchObject({ campusId: ids.campus, date: DAY, time: '08:30' });
    // Only the classes of the campus: not the class of the main building.
    expect(list.classes.map((c: { classGroupId: string }) => c.classGroupId)).toEqual([
      ids.campusClass,
    ]);
    const [block] = list.classes;
    expect(block.slot).toBe(1);
    expect(block.expected.map((p: { familyName: string }) => p.familyName)).toEqual(['Bruni']);
    expect(block.away).toMatchObject([{ familyName: 'Neri', status: 'out_of_class' }]);
    expect(JSON.stringify(list)).not.toMatch(/health/i);
  });

  it.skip('lists the whole school, and is not for a teacher of one class', async () => {
    const school = (
      await vicePrincipal.client.get(`/evacuation-list?date=${DAY}&time=08:30`)
    ).json();
    expect(school.classes.map((c: { classGroupId: string }) => c.classGroupId).sort()).toEqual(
      [ids.campusClass, s.classId, s.otherClassId].sort(),
    );
    expect(
      error(await s.teacher.client.get(`/campuses/${ids.campus}/evacuation-list?date=${DAY}`)),
    ).toEqual([403, 'role_required']);
  });
});
