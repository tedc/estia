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

// SEC-9 (audit of 20/11, M8 and B4): the registry and the absences only to who needs them. A
// teacher without posts reads no student, no family member and no class's enrolments; a teacher
// reads the students and the families of their classes; a substitute reads the absences of the day
// of the substitution only, not the history of the class; an absence of a class the student was
// in before does not come back with the new class.
const DAY = '2026-10-21'; // a Wednesday
const BEFORE = '2026-10-14';

describe.skipIf(!HAS_TEST_DATABASE)('registry and absences only to who needs them (SEC-9)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let vice: { userId: string; client: Client };
  let moved: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    vice = await addMember(s, 'vice_principal', 'Vicepreside');
    const posts = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    const post = posts.find((p: { subjectId: string }) => p.subjectId === s.subjectId).id;
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: post,
        weekday: 3,
        slot: 2,
        validFrom: '2026-09-01',
      }),
    );
    await created(
      s.secretary.post('/staff-absences', {
        userId: s.teacher.userId,
        kind: 'illness',
        startsOn: DAY,
        endsOn: DAY,
        fromSlot: 2,
        toSlot: 2,
      }),
    );
    await created(
      vice.client.post('/substitutions', {
        teachingId: post,
        date: DAY,
        slot: 2,
        substituteId: s.otherTeacher.userId,
      }),
    );
    // Absences of the class on another day and on the day of the substitution.
    for (const date of [BEFORE, DAY])
      await created(
        s.teacher.client.post('/attendance-events', {
          studentId: s.studentId,
          date,
          kind: 'absence',
        }),
      );
    // A student who was in 5ª A until 15/10 and then moved to 4ª B.
    moved = await created(
      s.secretary.post('/students', {
        givenName: 'Luca',
        familyName: 'Neri',
        birthDate: '2010-05-02',
      }),
    );
    const first = await created(
      s.secretary.post('/enrollments', {
        studentId: moved,
        classGroupId: s.otherClassId,
        startsOn: '2026-09-15',
      }),
    );
    await created(
      s.secretary.post('/attendance-events', { studentId: moved, date: BEFORE, kind: 'absence' }),
    );
    await created(
      s.secretary.post(`/enrollments/${first}/end`, {
        endsOn: '2026-10-15',
        reason: 'class_change',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: moved,
        classGroupId: s.classId,
        startsOn: '2026-10-16',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('gives a teacher without posts no registry of the school', async () => {
    const outsider = s.otherTeacher.client;
    expect((await outsider.get('/students')).json()).toEqual([]);
    const members = (await outsider.get('/members')).json() as { role: string }[];
    expect(members.length).toBeGreaterThan(0);
    expect(members.filter((m) => m.role === 'guardian' || m.role === 'student')).toEqual([]);
    expect(error(await outsider.get(`/classes/${s.classId}/enrollments`))).toEqual([
      403,
      'not_your_class',
    ]);
    // The office reads everything.
    expect((await s.secretary.get('/students')).json()).toHaveLength(2);
    expect((await s.secretary.get(`/classes/${s.classId}/enrollments`)).statusCode).toBe(200);
  });

  it('gives a teacher the students and the families of their classes', async () => {
    const students = (await s.teacher.client.get('/students')).json() as { id: string }[];
    expect(students.map((x) => x.id).sort()).toEqual([s.studentId, moved].sort());
    const members = (await s.teacher.client.get('/members')).json() as { userId: string }[];
    expect(members.some((m) => m.userId === s.parent.userId)).toBe(true);
    expect((await s.teacher.client.get(`/classes/${s.classId}/enrollments`)).statusCode).toBe(200);
    expect(error(await s.teacher.client.get(`/classes/${s.otherClassId}/enrollments`))).toEqual([
      403,
      'not_your_class',
    ]);
  });

  it('opens the absences of the day of a substitution only', async () => {
    const range = `from=2026-09-01&to=${DAY}`;
    const read = await s.otherTeacher.client.get(`/classes/${s.classId}/attendance?${range}`);
    expect(read.statusCode).toBe(200);
    expect((read.json() as { date: string }[]).map((e) => e.date)).toEqual([DAY]);
    // Without the day of the substitution in the period, nothing to read.
    expect(
      error(
        await s.otherTeacher.client.get(
          `/classes/${s.classId}/attendance?from=2026-09-01&to=${BEFORE}`,
        ),
      ),
    ).toEqual([403, 'not_your_class']);
  });

  it('does not bring back the absences of a class the student was in before', async () => {
    const range = `from=2026-09-01&to=${DAY}`;
    const ofClass = (
      await s.teacher.client.get(`/classes/${s.classId}/attendance?${range}`)
    ).json();
    expect(ofClass.filter((e: { studentId: string }) => e.studentId === moved)).toEqual([]);
    expect(ofClass).toHaveLength(2);
    const ofOld = (await s.secretary.get(`/classes/${s.otherClassId}/attendance?${range}`)).json();
    expect(ofOld.map((e: { studentId: string }) => e.studentId)).toEqual([moved]);
  });
});
