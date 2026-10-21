import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

// A Monday closed by the school for the whole school, and a Tuesday closed for the class only.
const CLOSED = '2026-11-09';
const CLASS_CLOSED = '2026-11-10';
const OPEN = '2026-11-11';

// TASK CAL-2: togli lo skip e fallo passare
/** No lesson and no absence on a day the class has no lessons (closure, holiday, suspension). */
describe.skipIf(!HAS_TEST_DATABASE)('register on closed days (CAL-2)', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    const closure = (extra: Record<string, unknown>) => ({
      schoolYearId: s.yearId,
      kind: 'school_closure',
      description: 'Chiusura deliberata dal consiglio d’istituto',
      ...extra,
    });
    await created(
      s.secretary.post('/calendar-closures', closure({ startsOn: CLOSED, endsOn: CLOSED })),
    );
    await created(
      s.secretary.post(
        '/calendar-closures',
        closure({ startsOn: CLASS_CLOSED, endsOn: CLASS_CLOSED, classGroupId: s.classId }),
      ),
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
      slot: 2,
      topic: 'Il Partenone',
    });
  const absence = (date: string) =>
    s.teacher.client.post('/attendance-events', {
      studentId: s.studentId,
      date,
      kind: 'absence',
    });

  it.skip('refuses signing a lesson on a closed day, with a stable code', async () => {
    expect(error(await lesson(CLOSED))).toEqual([422, 'no_lessons_that_day']);
    expect(error(await lesson(CLASS_CLOSED))).toEqual([422, 'no_lessons_that_day']);
    await created(lesson(OPEN));
  });

  it.skip('refuses an absence on a closed day, with the same code', async () => {
    expect(error(await absence(CLOSED))).toEqual([422, 'no_lessons_that_day']);
    expect(error(await absence(CLASS_CLOSED))).toEqual([422, 'no_lessons_that_day']);
    await created(absence(OPEN));
  });

  it.skip('says why in the message (the name of the closure)', async () => {
    const response = await lesson(CLOSED);
    expect(response.json().error.message).toMatch(/chiusura|non ci sono lezioni/i);
  });
});
