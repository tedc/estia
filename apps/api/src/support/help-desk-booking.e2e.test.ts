import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

/** Students book a help desk (sportello) themselves, up to its capacity. */
describe.skipIf(!HAS_TEST_DATABASE)('help desk booked by students', () => {
  let h: Harness;
  let s: SchoolFixture;
  let giulia: Client;
  let marco: Client;
  let marcoId: string;
  const ids: Record<string, string> = {};
  const course = (extra: Record<string, unknown> = {}) => ({
    schoolYearId: s.yearId,
    kind: 'help_desk',
    subjectId: s.subjectId,
    title: 'Sportello di storia dell’arte',
    teacherId: s.teacher.userId,
    startsOn: '2026-11-02',
    endsOn: '2026-12-18',
    capacity: 1,
    ...extra,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    const giuliaAccount = await addMember(s, 'student', 'Giulia Verdi');
    await created(
      s.secretary.post(`/students/${s.studentId}/account`, { userId: giuliaAccount.userId }),
    );
    giulia = giuliaAccount.client;
    marcoId = await created(
      s.secretary.post('/students', {
        givenName: 'Marco',
        familyName: 'Neri',
        birthDate: '2010-02-02',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: marcoId,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
    const marcoAccount = await addMember(s, 'student', 'Marco Neri');
    await created(
      s.secretary.post(`/students/${marcoId}/account`, { userId: marcoAccount.userId }),
    );
    marco = marcoAccount.client;
    ids.desk = await created(s.secretary.post('/support-courses', course()));
    ids.recovery = await created(
      s.secretary.post('/support-courses', course({ kind: 'recovery_course', capacity: 5 })),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('books the help desk until it is full, then answers 409', async () => {
    await created(
      giulia.post(`/support-courses/${ids.desk}/enrollments`, { studentId: s.studentId }),
    );
    expect(
      error(await marco.post(`/support-courses/${ids.desk}/enrollments`, { studentId: marcoId })),
    ).toEqual([409, 'course_full']);
  });

  it('books only for oneself, and not the courses the school assigns', async () => {
    expect(
      error(await giulia.post(`/support-courses/${ids.desk}/enrollments`, { studentId: marcoId })),
    ).toEqual([403, 'not_your_student']);
    expect(
      error(
        await giulia.post(`/support-courses/${ids.recovery}/enrollments`, {
          studentId: s.studentId,
        }),
      ),
    ).toEqual([403, 'not_your_course']);
  });
});
