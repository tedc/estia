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

/** REG-9: «nelle mie ore», the absences of a student in the lessons of a subject. */
describe.skipIf(!HAS_TEST_DATABASE)('absences in the lessons of a subject, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const mine = () => `/students/${s.studentId}/subject-absences`;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    for (const [slot, startsAt, endsAt] of [
      [1, '08:00', '09:00'],
      [2, '09:00', '10:00'],
    ] as const)
      await created(
        s.secretary.post('/slot-times', { slot, startsAt, endsAt, validFrom: '2026-09-01' }),
      );
    const lesson = (who: Client, subjectId: string, date: string, slot: number) =>
      created(
        who.post('/lessons', { classGroupId: s.classId, subjectId, date, slot, topic: 'Lezione' }),
      );
    await lesson(s.teacher.client, s.subjectId, '2026-10-19', 1);
    await lesson(s.otherTeacher.client, s.otherSubjectId, '2026-10-19', 2);
    await lesson(s.teacher.client, s.subjectId, '2026-10-20', 2);
    await lesson(s.teacher.client, s.subjectId, '2026-10-21', 1);
    await lesson(s.teacher.client, s.subjectId, '2026-10-22', 1);
    const event = (body: Record<string, unknown>) =>
      created(s.teacher.client.post('/attendance-events', { studentId: s.studentId, ...body }));
    // A day of absence: both subjects lose the lesson.
    await event({ date: '2026-10-19', kind: 'absence' });
    // An hourly absence in the 2nd hour.
    await event({ date: '2026-10-20', kind: 'hourly_absence', slot: 2, minutes: 60 });
    // In at 8:20: twenty minutes of the 1st hour.
    await event({
      date: '2026-10-21',
      kind: 'late_entry',
      slot: 1,
      minutes: 20,
      clockTime: '08:20',
      authorisation: { kind: 'teacher' },
    });
    // At PCTO in the 1st hour, then in at 9:10: present for the register in the 1st hour.
    await created(
      s.teacher.client.post('/out-of-class', {
        studentId: s.studentId,
        date: '2026-10-22',
        fromSlot: 1,
        toSlot: 1,
        kind: 'pcto',
      }),
    );
    await event({
      date: '2026-10-22',
      kind: 'late_entry',
      slot: 2,
      minutes: 70,
      clockTime: '09:10',
      authorisation: { kind: 'teacher' },
    });
  });

  afterAll(async () => {
    await h?.close();
  });

  it('gives the teacher the hours of their subject, with the lessons missed', async () => {
    const r = (await s.teacher.client.get(mine())).json();
    expect(r).toMatchObject({ classGroupId: s.classId, from: '2026-09-01', allSubjects: false });
    expect(r.subjects).toHaveLength(1);
    expect(r.subjects[0]).toMatchObject({
      subjectId: s.subjectId,
      mine: true,
      heldLessons: 4,
      heldMinutes: 240,
      missedLessons: 3,
      missedMinutes: 140,
    });
    expect(
      r.subjects[0].lessons.map((l: { date: string; reason: string; missedMinutes: number }) => [
        l.date,
        l.reason,
        l.missedMinutes,
      ]),
    ).toEqual([
      ['2026-10-19', 'absence', 60],
      ['2026-10-20', 'hourly_absence', 60],
      ['2026-10-21', 'late_entry', 20],
    ]);
    expect(r.subjects[0].lessons[0]).toMatchObject({
      justified: false,
      requiresJustification: true,
    });
  });

  it('keeps each teacher to their subjects; the office sees every subject', async () => {
    const other = (await s.otherTeacher.client.get(mine())).json();
    expect(other.subjects.map((x: { subjectId: string }) => x.subjectId)).toEqual([
      s.otherSubjectId,
    ]);
    expect(error(await s.otherTeacher.client.get(`${mine()}?subjectId=${s.subjectId}`))).toEqual([
      403,
      'not_your_subject',
    ]);
    const office = (await s.secretary.get(mine())).json();
    expect(office.allSubjects).toBe(true);
    expect(office.subjects).toHaveLength(2);
    expect(error(await s.parent.client.get(mine()))).toEqual([403, 'staff_only']);
  });

  it('counts in a period', async () => {
    const r = (await s.teacher.client.get(`${mine()}?from=2026-10-20&to=2026-10-21`)).json();
    expect(r.subjects[0]).toMatchObject({ heldLessons: 2, missedLessons: 2, missedMinutes: 80 });
    expect(error(await s.teacher.client.get(`${mine()}?from=2026-10-20`))).toEqual([
      400,
      'validation_failed',
    ]);
  });

  it('gives the number on each name of the class, for one subject', async () => {
    const url = `/classes/${s.classId}/subject-absences?subjectId=${s.subjectId}`;
    const r = (await s.teacher.client.get(url)).json();
    expect(r.students).toEqual([
      expect.objectContaining({ studentId: s.studentId, missedLessons: 3, missedMinutes: 140 }),
    ]);
    expect(error(await s.otherTeacher.client.get(url))).toEqual([403, 'not_your_subject']);
    expect(error(await s.teacher.client.get(`/classes/${s.classId}/subject-absences`))).toEqual([
      400,
      'validation_failed',
    ]);
  });

  it('follows the school’s choice on a lesson missed in part', async () => {
    expect((await s.teacher.client.get('/school/subject-absence-settings')).json()).toEqual({
      wholeLessonFromMinutes: null,
      shortCounts: true,
      reportCardShowsSubjects: true,
    });
    const body = { wholeLessonFromMinutes: 15, shortCounts: true, reportCardShowsSubjects: true };
    expect(error(await s.teacher.client.post('/school/subject-absence-settings', body))[0]).toBe(
      403,
    );
    expect(
      (await principal.client.post('/school/subject-absence-settings', body)).statusCode,
    ).toBeLessThan(300);
    const r = (await s.teacher.client.get(mine())).json();
    expect(r.subjects[0].missedMinutes).toBe(180);
    expect(r.subjects[0].lessons[2]).toMatchObject({ missedMinutes: 60, actualMinutes: 20 });
    expect(
      error(
        await principal.client.post('/school/subject-absence-settings', {
          ...body,
          wholeLessonFromMinutes: 0,
        }),
      ),
    ).toEqual([400, 'validation_failed']);
  });
});
