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
import { todayInItaly } from '../common/access';

/** Figures for the class teachers and the presidenza, from the register only. */
describe.skipIf(!HAS_TEST_DATABASE)('statistics, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };

  beforeAll(async () => {
    h = await startHarness();
    // 400 minutes a year: 100 may be missed.
    s = await setUpSchool(h, { annualMinutes: 400 });
    principal = await addMember(s, 'principal', 'Dirigente');
    const grade = (date: string, written: string) =>
      created(
        s.teacher.client.post('/grades', {
          studentId: s.studentId,
          subjectId: s.subjectId,
          date,
          kind: 'oral',
          written,
        }),
      );
    await grade('2026-10-01', '8');
    await grade('2026-10-05', '7');
    await grade('2026-10-12', '5');
    await grade('2026-10-19', '5');
    await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: '2026-10-20',
        kind: 'late_entry',
        minutes: 70,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('shows each student against the limit, and the grade distribution', async () => {
    const attendance = (
      await s.teacher.client.get(`/classes/${s.classId}/statistics/attendance`)
    ).json();
    expect(attendance.students[0]).toMatchObject({
      countedAbsentMinutes: 70,
      allowedAbsentMinutes: 100,
      share: 0.175,
    });
    const stats = (await s.teacher.client.get(`/classes/${s.classId}/statistics/grades`)).json();
    expect(stats.subjects[0]).toMatchObject({
      subjectName: 'Storia dell’arte',
      count: 4,
      average: 6.25,
    });
    expect(stats.subjects[0].distribution.find((d: { grade: number }) => d.grade === 5).count).toBe(
      2,
    );
  });

  it('flags the signals of dropping out', async () => {
    const risk = (await s.teacher.client.get(`/classes/${s.classId}/statistics/risk`)).json();
    expect(risk.shown).toBe(true);
    expect(risk.students).toMatchObject([
      { studentId: s.studentId, level: 'high', signals: ['absences', 'grades_falling'] },
    ]);
    expect(error(await s.otherTeacher.client.get(`/classes/${s.classId}/statistics/risk`))).toEqual(
      [403, 'not_your_class'],
    );
    expect(error(await s.parent.client.get(`/classes/${s.classId}/statistics/attendance`))).toEqual(
      [403, 'not_your_class'],
    );
  });

  it('gives the presidenza the school by class and the unsigned hours by teacher', async () => {
    expect(
      error(await s.teacher.client.get(`/statistics/school?schoolYearId=${s.yearId}`)),
    ).toEqual([403, 'role_required']);
    const school = (
      await principal.client.get(`/statistics/school?schoolYearId=${s.yearId}`)
    ).json();
    expect(school.classes.find((c: { className: string }) => c.className === '4ª B')).toMatchObject(
      {
        students: 1,
        dropoutHigh: 1,
      },
    );
    const teachings = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: teachings[0].id,
        weekday: 1,
        slot: 1,
        validFrom: '2026-09-01',
      }),
    );
    await created(
      s.teacher.client.post('/lessons', {
        classGroupId: s.classId,
        subjectId: s.subjectId,
        date: '2026-11-02',
        slot: 1,
        topic: 'Il Gotico',
      }),
    );
    // Mondays 2, 9 and 16 November: one signed.
    const unsigned = (
      await principal.client.get('/statistics/unsigned-hours?from=2026-11-01&to=2026-11-16')
    ).json();
    expect(unsigned.teachers).toEqual([
      {
        teacherId: s.teacher.userId,
        displayName: 'Prof. Rossi',
        expected: 3,
        signed: 1,
        unsigned: 2,
      },
    ]);
  });

  it('keeps the figures of the class from a substitute of the day', async () => {
    const vicePrincipal = await addMember(s, 'vice_principal', 'Vicepreside');
    const [post] = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    await created(
      vicePrincipal.client.post('/substitutions', {
        teachingId: post.id,
        date: todayInItaly(),
        slot: 4,
        substituteId: s.otherTeacher.userId,
      }),
    );
    for (const what of ['attendance', 'risk', 'grades'])
      expect(
        error(await s.otherTeacher.client.get(`/classes/${s.classId}/statistics/${what}`)),
      ).toEqual([403, 'not_your_class']);
    expect((await s.teacher.client.get(`/classes/${s.classId}/statistics/risk`)).statusCode).toBe(
      200,
    );
  });

  it('computes the averages of a subject in the class, for a period, with the pass mark', async () => {
    // Grades of 1, 5, 12 and 19 October: 8, 7, 5, 5.
    const year = (
      await s.teacher.client.get(`/classes/${s.classId}/averages?subjectId=${s.subjectId}`)
    ).json();
    expect(year).toMatchObject({
      passMark: 6,
      classAverage: 6.25,
      belowPassMark: 0,
      students: [{ studentId: s.studentId, average: 6.25, grades: 4 }],
    });
    const late = (
      await s.teacher.client.get(
        `/classes/${s.classId}/averages?subjectId=${s.subjectId}&from=2026-10-10&to=2026-10-31`,
      )
    ).json();
    expect(late).toMatchObject({ classAverage: 5, belowPassMark: 1 });
    expect(
      error(await s.parent.client.get(`/classes/${s.classId}/averages?subjectId=${s.subjectId}`)),
    ).toEqual([403, 'not_your_class']);
    expect(
      error(
        await s.otherTeacher.client.get(`/classes/${s.classId}/averages?subjectId=${s.subjectId}`),
      ),
    ).toEqual([403, 'not_your_class']);
  });

  // TEST-1: who must be refused.
  it('keeps the hours left unsigned to the presidenza', async () => {
    expect(
      error(await s.teacher.client.get('/statistics/unsigned-hours?from=2026-11-01&to=2026-11-16')),
    ).toEqual([403, 'role_required']);
  });
});
