import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, type Harness, identitySession, startHarness } from '../../test/harness';
import { type Client, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

// TASK REC-1: togli lo skip e fallo passare.
// A help desk (sportello) has sessions with a number of places (`capacity` in
// `POST /support-courses/:id/sessions`); a student books one for themselves
// (`POST /support-sessions/:id/bookings` with their `studentId`) until it is full: the next gets
// 409 `session_full`. Like the bookings of the meetings (apps/api/src/meetings/), one booking per
// student and session, withdrawn by cancellation.
describe.skip('help desk: bookings by the students (REC-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let giulia: Client;
  let luca: Client;
  const ids: Record<string, string> = {};
  const studentClient = async (studentId: string, email: string) => {
    const linked = await s.secretary.post(`/students/${studentId}/account`, { email });
    return as(h, await identitySession(h, linked.json().userId, 'spid'), s.schoolId);
  };
  const book = (client: Client, studentId: string) =>
    client.post(`/support-sessions/${ids.session}/bookings`, { studentId });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    ids.luca = await created(
      s.secretary.post('/students', {
        givenName: 'Luca',
        familyName: 'Bruni',
        birthDate: '2010-06-01',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.luca,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
    giulia = await studentClient(s.studentId, 'giulia.studente@example.test');
    luca = await studentClient(ids.luca, 'luca.studente@example.test');
    ids.course = await created(
      s.secretary.post('/support-courses', {
        schoolYearId: s.yearId,
        kind: 'help_desk',
        subjectId: s.subjectId,
        title: 'Sportello di storia dell’arte',
        teacherId: s.teacher.userId,
        startsOn: '2026-11-01',
        endsOn: '2027-05-31',
      }),
    );
    ids.session = await created(
      s.teacher.client.post(`/support-courses/${ids.course}/sessions`, {
        date: '2026-11-12',
        durationMinutes: 60,
        topic: 'Il Romanico',
        capacity: 1,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is booked by the student for themselves, until full', async () => {
    expect(
      error(
        await giulia.post(`/support-sessions/${ids.session}/bookings`, { studentId: ids.luca }),
      ),
    ).toEqual([403, 'not_your_student']);
    await created(book(giulia, s.studentId));
    expect(error(await book(giulia, s.studentId))).toEqual([409, 'already_exists']);
    expect(error(await book(luca, ids.luca as string))).toEqual([409, 'session_full']);
    const course = (await s.teacher.client.get(`/support-courses/${ids.course}`)).json();
    expect(course.sessions[0]).toMatchObject({ capacity: 1, booked: 1 });
  });
});
