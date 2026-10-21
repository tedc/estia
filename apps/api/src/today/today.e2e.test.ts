import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

// A Wednesday of the school year: the cockpit takes the day, so the test never meets a Sunday.
const TODAY = '2026-10-21';

/** The teacher cockpit tells what to do: sign, accept, look after a student. */
describe.skipIf(!HAS_TEST_DATABASE)('teacher cockpit, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    // 400 minutes a year: 100 may be missed, attention from 80.
    s = await setUpSchool(h, { annualMinutes: 400 });
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts with the class to sign and nothing else', async () => {
    const today = (await s.teacher.client.get(`/me/today?date=${TODAY}`)).json();
    expect(today).toEqual({
      date: TODAY,
      unsignedHours: [
        {
          classGroupId: s.classId,
          className: '4ª B',
          subjectId: s.subjectId,
          subjectName: 'Storia dell’arte',
          slot: null,
          basis: 'teaching',
        },
      ],
      pendingJustifications: [],
      studentsAtRisk: [],
      classesWithoutLessons: [],
    });
  });

  it('drops the hour once a lesson is signed', async () => {
    await created(
      s.teacher.client.post('/lessons', {
        classGroupId: s.classId,
        subjectId: s.subjectId,
        date: TODAY,
        slot: 1,
        topic: 'Il Romanico',
      }),
    );
    expect((await s.teacher.client.get(`/me/today?date=${TODAY}`)).json().unsignedHours).toEqual(
      [],
    );
  });

  it('lists a justification to accept until it is accepted', async () => {
    const absence = await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: TODAY,
        kind: 'absence',
      }),
    );
    const justification = await created(
      s.parent.client.post('/justifications', { attendanceEventId: absence, reason: 'febbre' }),
    );
    const pending = (await s.teacher.client.get(`/me/today?date=${TODAY}`)).json()
      .pendingJustifications;
    expect(pending).toMatchObject([
      {
        justificationId: justification,
        studentId: s.studentId,
        familyName: 'Verdi',
        eventKind: 'absence',
        reason: 'febbre',
      },
    ]);
    await created(s.teacher.client.post(`/justifications/${justification}/accept`, {}));
    expect(
      (await s.teacher.client.get(`/me/today?date=${TODAY}`)).json().pendingJustifications,
    ).toEqual([]);
  });

  it('flags a student at risk for attendance and for an insufficient average', async () => {
    // 60 minutes of absence (one lesson) + 30 late = 90: at risk (limit 100, attention 80).
    await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: TODAY,
        kind: 'late_entry',
        minutes: 30,
      }),
    );
    await created(
      s.teacher.client.post('/grades', {
        studentId: s.studentId,
        subjectId: s.subjectId,
        date: TODAY,
        kind: 'written',
        written: '4½',
      }),
    );
    expect((await s.teacher.client.get(`/me/today?date=${TODAY}`)).json().studentsAtRisk).toEqual([
      {
        studentId: s.studentId,
        givenName: 'Giulia',
        familyName: 'Verdi',
        classGroupId: s.classId,
        reasons: [
          { kind: 'attendance', status: 'at_risk' },
          {
            kind: 'low_average',
            subjectId: s.subjectId,
            subjectName: 'Storia dell’arte',
            average: 4.5,
          },
        ],
      },
    ]);
  });

  it('shows a teacher without classes an empty day', async () => {
    expect((await s.otherTeacher.client.get(`/me/today?date=${TODAY}`)).json()).toEqual({
      date: TODAY,
      unsignedHours: [],
      pendingJustifications: [],
      studentsAtRisk: [],
      classesWithoutLessons: [],
    });
  });

  it('has nothing to sign on a holiday or a closure of the class', async () => {
    const holiday = (await s.teacher.client.get('/me/today?date=2026-11-02')).json();
    expect(holiday.unsignedHours).toHaveLength(1);
    expect((await s.teacher.client.get('/me/today?date=2026-11-01')).json()).toMatchObject({
      unsignedHours: [],
      classesWithoutLessons: [
        { classGroupId: s.classId, reason: 'national_holiday', name: 'Ognissanti' },
      ],
    });
    await created(
      s.secretary.post('/calendar-closures', {
        schoolYearId: s.yearId,
        kind: 'suspension',
        startsOn: '2026-11-02',
        endsOn: '2026-11-02',
        classGroupId: s.classId,
        description: 'Aula inagibile',
      }),
    );
    expect((await s.teacher.client.get('/me/today?date=2026-11-02')).json()).toMatchObject({
      unsignedHours: [],
      classesWithoutLessons: [{ reason: 'suspension', name: 'Aula inagibile' }],
    });
  });

  it('is for staff only', async () => {
    expect(error(await s.parent.client.get(`/me/today?date=${TODAY}`))).toEqual([
      403,
      'role_required',
    ]);
  });
});
