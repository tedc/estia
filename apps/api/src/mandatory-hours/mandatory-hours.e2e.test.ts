import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';

/** Educazione civica and orientation from tagged lessons; PCTO hours per student. */
describe.skipIf(!HAS_TEST_DATABASE)('mandatory hours and PCTO, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let support: Awaited<ReturnType<typeof addMember>>;
  const ids: Record<string, string> = {};
  const lesson = (slot: number, tags: string[], durationMinutes = 60) => ({
    classGroupId: s.classId,
    subjectId: s.subjectId,
    date: DAY,
    slot,
    durationMinutes,
    topic: 'Tutela del patrimonio culturale',
    tags,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    support = await addMember(s, 'teacher', 'Prof. Neri');
    const sostegno = await created(s.secretary.post('/subjects', { name: 'Sostegno' }));
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: support.userId,
        classGroupId: s.classId,
        subjectId: sostegno,
        kind: 'support',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('counts tagged lessons for the class and credits each teacher who signed', async () => {
    ids.first = await created(s.teacher.client.post('/lessons', lesson(1, ['civic_education'])));
    await created(support.client.post(`/lessons/${ids.first}/sign`));
    await created(
      s.teacher.client.post('/lessons', lesson(2, ['civic_education', 'orientation'], 55)),
    );
    await created(s.teacher.client.post('/lessons', lesson(3, [])));
    ids.cancelled = await created(s.teacher.client.post('/lessons', lesson(4, ['orientation'])));
    await created(
      s.teacher.client.post(`/lessons/${ids.cancelled}/cancel`, { reason: 'ora errata' }),
    );

    const report = (await s.teacher.client.get(`/classes/${s.classId}/mandatory-hours`)).json();
    expect(report.level).toBe(4);
    const [civic, orientation] = report.requirements;
    expect(civic).toMatchObject({
      tag: 'civic_education',
      requiredMinutes: 33 * 60,
      doneMinutes: 115,
      remainingMinutes: 33 * 60 - 115,
      curricularOnly: true,
    });
    expect(
      civic.byTeacher.map((t: { teacherName: string; minutes: number }) => [
        t.teacherName,
        t.minutes,
      ]),
    ).toEqual([
      ['Prof. Rossi', 115],
      ['Prof. Neri', 60],
    ]);
    expect(orientation).toMatchObject({
      tag: 'orientation',
      doneMinutes: 55,
      requiredMinutes: 30 * 60,
    });
    const listed = (
      await s.teacher.client.get(`/classes/${s.classId}/lessons?from=${DAY}&to=${DAY}`)
    ).json();
    expect(listed.find((l: { id: string }) => l.id === ids.first).tags).toEqual([
      'civic_education',
    ]);
    expect(error(await s.parent.client.get(`/classes/${s.classId}/mandatory-hours`))).toEqual([
      403,
      'not_your_class',
    ]);
  });

  it('records PCTO hours per student with a running total', async () => {
    const activity = (hours: number, activityName: string) => ({
      studentId: s.studentId,
      schoolYearId: s.yearId,
      activity: activityName,
      startsOn: '2026-10-05',
      endsOn: '2026-10-09',
      hours,
      tutorName: 'Mario Bianchi (struttura ospitante)',
    });
    ids.hotel = await created(
      s.teacher.client.post('/pcto-activities', activity(4, 'Reception in hotel')),
    );
    await created(s.teacher.client.post('/pcto-activities', activity(2.5, 'Corso sicurezza')));
    expect(
      error(await s.otherTeacher.client.post('/pcto-activities', activity(1, 'Non mia classe'))),
    ).toEqual([403, 'not_your_class']);
    const pcto = (await s.parent.client.get(`/students/${s.studentId}/pcto`)).json();
    expect(pcto.totalMinutes).toBe(390);
    expect(pcto.activities.map((a: { minutes: number }) => a.minutes)).toEqual([240, 150]);
    await created(
      s.teacher.client.post(`/pcto-activities/${ids.hotel}/cancel`, { reason: 'duplicata' }),
    );
    expect((await s.teacher.client.get(`/students/${s.studentId}/pcto`)).json().totalMinutes).toBe(
      150,
    );
  });

  it('tells the PCTO minimum of the student from the kind of course', async () => {
    const course = await created(
      s.secretary.post('/courses', { name: 'Tecnico informatico', pctoTrack: 'tecnico' }),
    );
    const cls = await created(
      s.secretary.post('/classes', {
        schoolYearId: s.yearId,
        level: 3,
        section: 'T',
        courseId: course,
      }),
    );
    const student = await created(
      s.secretary.post('/students', {
        givenName: 'Marta',
        familyName: 'Neri',
        birthDate: '2009-04-04',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: student,
        classGroupId: cls,
        startsOn: '2026-09-15',
      }),
    );
    expect((await s.secretary.get(`/students/${student}/pcto`)).json().requiredMinutes).toBe(
      150 * 60,
    );
    // Without a course, nobody knows: null, not a guess.
    expect(
      (await s.secretary.get(`/students/${s.studentId}/pcto`)).json().requiredMinutes,
    ).toBeNull();
  });

  it('counts orientation outside the timetable in years I and II only', async () => {
    const first = await created(
      s.secretary.post('/classes', { schoolYearId: s.yearId, level: 1, section: 'O' }),
    );
    const activity = {
      tag: 'orientation',
      date: '2026-10-20',
      minutes: 120,
      description: 'Visita al salone dell’orientamento',
    };
    expect(
      error(await s.teacher.client.post(`/classes/${first}/extracurricular-activities`, activity)),
    ).toEqual([403, 'not_your_class']);
    await created(s.secretary.post(`/classes/${first}/extracurricular-activities`, activity));
    const orientation = async (classId: string) =>
      (await s.secretary.get(`/classes/${classId}/mandatory-hours`))
        .json()
        .requirements.find((r: { tag: string }) => r.tag === 'orientation');
    expect(await orientation(first)).toMatchObject({
      doneMinutes: 120,
      extracurricularMinutes: 120,
    });
    // In year IV only curricular hours count: the same activity adds nothing.
    const before = (await orientation(s.classId)).doneMinutes;
    await created(s.secretary.post(`/classes/${s.classId}/extracurricular-activities`, activity));
    expect((await orientation(s.classId)).doneMinutes).toBe(before);
  });
});
