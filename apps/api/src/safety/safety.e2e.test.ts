import { auditLog } from '@registro/db';
import { isoWeekday } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';

/** Who is in the room at a moment; health notes only for who must know, every read on record. */
describe.skipIf(!HAS_TEST_DATABASE)('evacuation list and health notes, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};
  const names = (people: { familyName: string }[]) => people.map((p) => p.familyName);
  const list = async (query: string) =>
    (await s.teacher.client.get(`/classes/${s.classId}/evacuation-list?${query}`)).json();

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    for (const [slot, startsAt, endsAt] of [
      [1, '08:00', '08:55'],
      [2, '08:55', '09:50'],
      [3, '10:00', '10:55'],
    ] as const)
      await created(
        s.secretary.post('/slot-times', { slot, startsAt, endsAt, validFrom: '2026-09-14' }),
      );
    const posts = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    const religionTeacher = await addMember(s, 'teacher', 'Prof. Gialli');
    const irc = await created(s.secretary.post('/subjects', { name: 'Religione cattolica' }));
    const religionPost = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: religionTeacher.userId,
        classGroupId: s.classId,
        subjectId: irc,
        kind: 'religion',
      }),
    );
    for (const [teachingId, slot] of [
      [posts[0].id, 1],
      [posts[0].id, 2],
      [religionPost, 3],
    ])
      await created(
        s.secretary.post('/timetable-entries', {
          teachingId,
          weekday: isoWeekday(DAY),
          slot,
          durationMinutes: 55,
          validFrom: '2026-09-14',
        }),
      );
    for (const familyName of ['Bruni', 'Neri', 'Rossi', 'Gallo', 'Fabbri']) {
      ids[familyName] = await created(
        s.secretary.post('/students', {
          givenName: 'Studente',
          familyName,
          birthDate: '2010-01-01',
        }),
      );
      await created(
        s.secretary.post('/enrollments', {
          studentId: ids[familyName],
          classGroupId: s.classId,
          startsOn: '2026-09-15',
        }),
      );
    }
    const event = (studentId: string, kind: string, extra = {}) =>
      created(
        s.teacher.client.post('/attendance-events', { studentId, date: DAY, kind, ...extra }),
      );
    await event(ids.Bruni as string, 'late_entry', {
      clockTime: '09:00',
      authorisation: { kind: 'teacher' },
    });
    await event(ids.Neri as string, 'early_exit', { clockTime: '10:30', minutes: 25 });
    await event(ids.Gallo as string, 'absence');
    await created(
      s.teacher.client.post('/out-of-class', {
        studentId: ids.Rossi,
        date: DAY,
        fromSlot: 3,
        toSlot: 3,
        kind: 'pcto',
      }),
    );
    await created(
      s.secretary.post('/religion-choices', {
        studentId: ids.Fabbri,
        schoolYearId: s.yearId,
        choice: 'leave_school',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lists who is in the room at the first hour', async () => {
    const first = await list(`date=${DAY}&time=08:30`);
    expect(first).toMatchObject({ slot: 1, time: '08:30', religionHour: false });
    expect(names(first.expected)).toEqual(['Fabbri', 'Neri', 'Rossi', 'Verdi']);
    expect(
      first.away.map((a: { familyName: string; status: string }) => [a.familyName, a.status]),
    ).toEqual([
      ['Bruni', 'not_yet_entered'],
      ['Gallo', 'absent'],
    ]);
  });

  it('follows the clock: entered, exited, out of class, away in the religion hour', async () => {
    expect(names((await list(`date=${DAY}&time=09:55`)).expected)).toEqual([
      'Bruni',
      'Fabbri',
      'Neri',
      'Rossi',
      'Verdi',
    ]);
    const third = await list(`date=${DAY}&time=10:40`);
    expect(third).toMatchObject({ slot: 3, religionHour: true });
    expect(names(third.expected)).toEqual(['Bruni', 'Verdi']);
    expect(
      third.away.map((a: { familyName: string; status: string }) => [a.familyName, a.status]),
    ).toEqual([
      ['Fabbri', 'not_attending_religion'],
      ['Gallo', 'absent'],
      ['Neri', 'exited'],
      ['Rossi', 'out_of_class'],
    ]);
    // By hour only, the exit at 10:30 in the third hour is taken as happened.
    expect(names((await list(`date=${DAY}&slot=3`)).expected)).toEqual(['Bruni', 'Verdi']);
  });

  it('refuses a moment with no lesson, and a date without an hour', async () => {
    expect(
      error(
        await s.teacher.client.get(`/classes/${s.classId}/evacuation-list?date=${DAY}&time=07:30`),
      ),
    ).toEqual([422, 'outside_school_hours']);
    expect(
      error(await s.teacher.client.get(`/classes/${s.classId}/evacuation-list?date=${DAY}`)),
    ).toEqual([400, 'slot_required']);
    expect(
      error(await s.parent.client.get(`/classes/${s.classId}/evacuation-list?date=${DAY}&slot=1`)),
    ).toEqual([403, 'not_your_class']);
  });

  it('keeps health notes to the administration and the class teachers, auditing every read', async () => {
    const note = { kind: 'life_saving_medication', text: 'Adrenalina autoiniettabile nello zaino' };
    expect(
      error(await s.teacher.client.post(`/students/${s.studentId}/health-notes`, note)),
    ).toEqual([403, 'role_required']);
    ids.note = await created(s.secretary.post(`/students/${s.studentId}/health-notes`, note));
    // The evacuation list says there is a note, never what it says.
    const evacuation = await s.teacher.client.get(
      `/classes/${s.classId}/evacuation-list?date=${DAY}&slot=1`,
    );
    const everyone = [...evacuation.json().expected, ...evacuation.json().away];
    expect(everyone.find((p: { studentId: string }) => p.studentId === s.studentId)).toMatchObject({
      hasHealthNote: true,
    });
    expect(evacuation.body).not.toContain('Adrenalina');
    const read = (await s.teacher.client.get(`/students/${s.studentId}/health-notes`)).json();
    expect(read).toMatchObject([{ id: ids.note, kind: 'life_saving_medication', text: note.text }]);
    expect(error(await s.parent.client.get(`/students/${s.studentId}/health-notes`))).toEqual([
      403,
      'health_access_denied',
    ]);
    expect(error(await s.otherTeacher.client.get(`/students/${s.studentId}/health-notes`))).toEqual(
      [403, 'not_your_student'],
    );
    await s.secretary.get(`/students/${s.studentId}/health-notes`);
    const reads = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'health_note.read'), eq(auditLog.targetId, s.studentId)));
    expect(reads).toHaveLength(2);
    const written = await h.owner.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.targetId, ids.note as string));
    expect(JSON.stringify([...reads, ...written].map((r) => r.details))).not.toContain(
      'Adrenalina',
    );
  });
});
