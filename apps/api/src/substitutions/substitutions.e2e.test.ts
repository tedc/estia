import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';

/** Who signs an hour, in which role, and homework that is due on a date. */
describe.skipIf(!HAS_TEST_DATABASE)('signatures, substitutions and homework, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let vicePrincipal: Awaited<ReturnType<typeof addMember>>;
  let supportTeacher: Awaited<ReturnType<typeof addMember>>;
  const ids: Record<string, string> = {};
  const lesson = (subjectId: string, slot: number, extra = {}) => ({
    classGroupId: s.classId,
    subjectId,
    date: DAY,
    slot,
    topic: 'Il Barocco',
    ...extra,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    vicePrincipal = await addMember(s, 'vice_principal', 'Vicepreside');
    supportTeacher = await addMember(s, 'teacher', 'Prof. Neri');
    const sostegno = await created(s.secretary.post('/subjects', { name: 'Sostegno' }));
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: supportTeacher.userId,
        classGroupId: s.classId,
        subjectId: sostegno,
        kind: 'support',
      }),
    );
    const posts = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    ids.artPost = posts.find((p: { subjectId: string }) => p.subjectId === s.subjectId).id;
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lets only the presidenza assign a substitution, to a free colleague', async () => {
    const substitution = (substituteId: string, slot = 3) => ({
      teachingId: ids.artPost,
      date: DAY,
      slot,
      substituteId,
    });
    expect(
      error(await s.secretary.post('/substitutions', substitution(s.otherTeacher.userId))),
    ).toEqual([403, 'role_required']);
    expect(
      error(await vicePrincipal.client.post('/substitutions', substitution(s.teacher.userId))),
    ).toEqual([422, 'substitute_is_absent_teacher']);
    expect(
      error(await vicePrincipal.client.post('/substitutions', substitution(s.parent.userId))),
    ).toEqual([400, 'substitute_not_teacher']);
    ids.substitution = await created(
      vicePrincipal.client.post('/substitutions', substitution(s.otherTeacher.userId)),
    );
    expect(
      error(await vicePrincipal.client.post('/substitutions', substitution(supportTeacher.userId))),
    ).toEqual([409, 'already_exists']);
    const mine = (
      await s.otherTeacher.client.get(`/me/substitutions?from=${DAY}&to=${DAY}`)
    ).json();
    expect(mine).toMatchObject([
      { id: ids.substitution, slot: 3, subjectId: s.subjectId, absentTeacherId: s.teacher.userId },
    ]);
  });

  it('lets the substitute sign that hour only, for the absent teacher’s subject', async () => {
    expect(
      error(await s.otherTeacher.client.post('/lessons', lesson(s.otherSubjectId, 3))),
    ).toEqual([400, 'substitution_subject_mismatch']);
    expect(error(await s.otherTeacher.client.post('/lessons', lesson(s.subjectId, 4)))).toEqual([
      403,
      'not_your_class',
    ]);
    ids.covered = await created(s.otherTeacher.client.post('/lessons', lesson(s.subjectId, 3)));
    // The substitute keeps the roll call of the class that day.
    await created(
      s.otherTeacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: DAY,
        kind: 'hourly_absence',
        slot: 3,
        minutes: 60,
      }),
    );
    // …but grades belong to the subject's teachers.
    expect(
      error(
        await s.otherTeacher.client.post('/grades', {
          studentId: s.studentId,
          subjectId: s.subjectId,
          date: DAY,
          kind: 'oral',
          written: '7',
        }),
      ),
    ).toEqual([403, 'not_your_class']);
  });

  it('records the role of every signature', async () => {
    ids.own = await created(s.teacher.client.post('/lessons', lesson(s.subjectId, 1)));
    await created(supportTeacher.client.post(`/lessons/${ids.own}/sign`));
    await created(supportTeacher.client.post(`/lessons/${ids.covered}/sign`));
    const lessons = (
      await s.teacher.client.get(`/classes/${s.classId}/lessons?from=${DAY}&to=${DAY}`)
    ).json();
    const roles = (id: string) =>
      lessons
        .find((l: { id: string }) => l.id === id)
        .signatures.map((x: { role: string; substitutionId: string | null }) => [
          x.role,
          x.substitutionId,
        ]);
    expect(roles(ids.own as string)).toEqual([
      ['curricular', null],
      ['support', null],
    ]);
    expect(roles(ids.covered as string)).toEqual([
      ['substitute', ids.substitution],
      ['support', null],
    ]);
  });

  it('keeps a used substitution', async () => {
    expect(
      error(
        await vicePrincipal.client.post(`/substitutions/${ids.substitution}/cancel`, {
          reason: 'docente rientrato',
        }),
      ),
    ).toEqual([422, 'substitution_signed']);
  });

  it('lists homework by due date, alongside the free-text homework', async () => {
    expect(
      error(
        await s.teacher.client.post(
          '/lessons',
          lesson(s.subjectId, 2, { assignments: [{ text: 'Esercizi', dueOn: '2026-10-20' }] }),
        ),
      ),
    ).toEqual([400, 'due_before_assigned']);
    await created(
      s.teacher.client.post(
        '/lessons',
        lesson(s.subjectId, 2, {
          homework: 'Ripassare il capitolo 4',
          assignments: [
            { text: 'Scheda su Bernini', dueOn: '2026-10-28' },
            { text: 'Leggere pp. 120-124', dueOn: '2026-10-23' },
          ],
        }),
      ),
    );
    const agenda = (
      await s.parent.client.get(`/classes/${s.classId}/agenda?from=2026-10-22&to=2026-10-31`)
    ).json();
    expect(
      agenda.assignments.map((a: { dueOn: string; text: string }) => [a.dueOn, a.text]),
    ).toEqual([
      ['2026-10-23', 'Leggere pp. 120-124'],
      ['2026-10-28', 'Scheda su Bernini'],
    ]);
    // The free-text homework is listed by the day it was given, outside this range.
    expect(agenda.homework).toEqual([]);
    const sameDay = (
      await s.parent.client.get(`/classes/${s.classId}/agenda?from=${DAY}&to=${DAY}`)
    ).json();
    expect(sameDay.homework.map((x: { homework: string }) => x.homework)).toEqual([
      'Ripassare il capitolo 4',
    ]);

    const first = agenda.assignments[0].id;
    expect(
      error(
        await s.otherTeacher.client.post(`/homework-assignments/${first}/cancel`, {
          reason: 'non mio',
        }),
      ),
    ).toEqual([403, 'not_your_assignment']);
    await created(
      s.teacher.client.post(`/homework-assignments/${first}/cancel`, { reason: 'rinviato' }),
    );
    const after = (
      await s.parent.client.get(`/classes/${s.classId}/agenda?from=2026-10-22&to=2026-10-31`)
    ).json();
    expect(after.assignments.map((a: { text: string }) => a.text)).toEqual(['Scheda su Bernini']);
  });
});
