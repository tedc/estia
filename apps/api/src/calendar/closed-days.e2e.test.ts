import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const CLOSED = '2026-10-16';
const OPEN = '2026-10-19';

/** On a closure of the class nothing is recorded in its register, with a stable code. */
describe.skipIf(!HAS_TEST_DATABASE)('register acts refused on closed days', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    await created(
      s.secretary.post('/calendar-closures', {
        schoolYearId: s.yearId,
        kind: 'school_closure',
        startsOn: CLOSED,
        endsOn: CLOSED,
        classGroupId: s.classId,
        description: 'Ponte deliberato dal consiglio d’istituto',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  const lesson = (date: string) =>
    s.teacher.client.post('/lessons', {
      classGroupId: s.classId,
      subjectId: s.subjectId,
      date,
      slot: 1,
      topic: 'Il Partenone',
    });

  it('refuses a lesson, an absence and an activity on a closure, not the day after', async () => {
    expect(error(await lesson(CLOSED))).toEqual([422, 'school_closed']);
    expect(
      error(
        await s.teacher.client.post('/attendance-events', {
          studentId: s.studentId,
          date: CLOSED,
          kind: 'absence',
        }),
      ),
    ).toEqual([422, 'school_closed']);
    expect(
      error(
        await s.teacher.client.post('/out-of-class', {
          studentId: s.studentId,
          date: CLOSED,
          fromSlot: 2,
          toSlot: 3,
          kind: 'pcto',
        }),
      ),
    ).toEqual([422, 'school_closed']);
    const refused = await lesson(CLOSED);
    expect(refused.json().error.message).toMatch(/Ponte/);
    await created(lesson(OPEN));
  });
});
