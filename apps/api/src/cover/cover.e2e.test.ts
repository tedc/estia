import { notificationOutbox } from '@registro/db';
import { addDays } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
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

// A Thursday (ISO weekday 4).
const DAY = '2026-11-05';

/** A teacher is absent: the hours left uncovered, who can take them, the substitution. */
describe.skipIf(!HAS_TEST_DATABASE)('staff absences and cover, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let vice: { userId: string; client: Client };
  let busy: { userId: string; client: Client };
  let atDisposal: { userId: string; client: Client };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    vice = await addMember(s, 'vice_principal', 'Vicepreside');
    busy = await addMember(s, 'teacher', 'Prof. Occupato');
    atDisposal = await addMember(s, 'teacher', 'Prof. Disponibile');
    const teachings = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: teachings[0].id,
        weekday: 4,
        slot: 2,
        validFrom: '2026-09-01',
      }),
    );
    const busyPost = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: busy.userId,
        classGroupId: s.otherClassId,
        subjectId: s.otherSubjectId,
      }),
    );
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: busyPost,
        weekday: 4,
        slot: 2,
        validFrom: '2026-09-01',
      }),
    );
    await created(
      s.secretary.post('/staff-availability', {
        teacherId: atDisposal.userId,
        weekday: 4,
        slot: 2,
        validFrom: '2026-09-01',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('records the absence, restricted to the administration', async () => {
    const absence = {
      userId: s.teacher.userId,
      kind: 'illness',
      startsOn: DAY,
      endsOn: DAY,
      fromSlot: 1,
      toSlot: 3,
    };
    expect(error(await s.otherTeacher.client.post('/staff-absences', absence))).toEqual([
      403,
      'role_required',
    ]);
    // An absence of the personnel is for the personnel, never for a parent.
    expect(
      error(await s.secretary.post('/staff-absences', { ...absence, userId: s.parent.userId })),
    ).toEqual([404, 'member_not_found']);
    await created(s.secretary.post('/staff-absences', absence));
    const list = (await s.secretary.get(`/staff-absences?from=${DAY}&to=${DAY}`)).json();
    expect(list).toMatchObject([
      { displayName: 'Prof. Rossi', kind: 'illness', fromSlot: 1, toSlot: 3 },
    ]);
    // The absent teacher has nothing to sign that day.
    expect((await s.teacher.client.get(`/me/today?date=${DAY}`)).json().unsignedHours).toEqual([]);
  });

  it('shows the uncovered hour and the free teachers, best first', async () => {
    expect(error(await s.secretary.get(`/cover/dashboard?date=${DAY}`))).toEqual([
      403,
      'role_required',
    ]);
    const dashboard = (await vice.client.get(`/cover/dashboard?date=${DAY}`)).json();
    expect(dashboard.uncovered).toHaveLength(1);
    const [hour] = dashboard.uncovered;
    expect(hour).toMatchObject({ className: '4ª B', slot: 2, absentTeacherName: 'Prof. Rossi' });
    const names = hour.candidates.map((c: { displayName: string }) => c.displayName);
    expect(names[0]).toBe('Prof. Disponibile');
    expect(names).toContain('Prof. Bianchi');
    expect(names).not.toContain('Prof. Occupato');
  });

  it('frees the teacher whose own class is away on a stage, ahead of an extra hour', async () => {
    await created(
      s.secretary.post('/class-events', {
        classGroupId: s.otherClassId,
        date: DAY,
        kind: 'work_placement',
        note: 'Stage in albergo',
      }),
    );
    const [hour] = (await vice.client.get(`/cover/dashboard?date=${DAY}`)).json().uncovered;
    const freed = hour.candidates.find(
      (c: { displayName: string }) => c.displayName === 'Prof. Occupato',
    );
    expect(freed).toMatchObject({ freed: true, reasons: expect.arrayContaining(['freed']) });
    const names = hour.candidates.map((c: { displayName: string }) => c.displayName);
    // At disposal first, then the freed hour, then who would do an extra hour.
    expect(names.indexOf('Prof. Occupato')).toBeLessThan(names.indexOf('Prof. Bianchi'));
    expect(names[0]).toBe('Prof. Disponibile');
  });

  it('creates the substitution from the choice, with the hour bank', async () => {
    await created(
      s.secretary.post('/hour-bank-entries', {
        teacherId: s.otherTeacher.userId,
        date: '2026-10-20',
        kind: 'owed',
        minutes: 60,
        note: 'Permesso breve',
      }),
    );
    const teachings = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    await created(
      vice.client.post('/cover/assign', {
        teachingId: teachings[0].id,
        date: DAY,
        slot: 2,
        substituteId: s.otherTeacher.userId,
        recovers: true,
      }),
    );
    const after = (await vice.client.get(`/cover/dashboard?date=${DAY}`)).json();
    expect(after.uncovered).toEqual([]);
    expect(after.covered).toMatchObject([
      {
        className: '4ª B',
        slot: 2,
        substituteName: 'Prof. Bianchi',
        absentTeacherName: 'Prof. Rossi',
      },
    ]);
    const bank = (
      await s.otherTeacher.client.get(`/teachers/${s.otherTeacher.userId}/hour-bank`)
    ).json();
    expect(bank.balance).toBe(0);
    expect(
      error(await s.otherTeacher.client.get(`/teachers/${s.teacher.userId}/hour-bank`)),
    ).toEqual([403, 'role_required']);
    const cockpit = (await s.otherTeacher.client.get(`/me/today?date=${DAY}`)).json();
    expect(cockpit.unsignedHours).toMatchObject([
      { className: '4ª B', slot: 2, basis: 'substitution' },
    ]);
  });

  it('tells the substitute at once, by email too, and shows who has seen it (SUB-1)', async () => {
    const queued = await h.owner.db
      .select()
      .from(notificationOutbox)
      .where(
        and(
          eq(notificationOutbox.userId, s.otherTeacher.userId),
          eq(notificationOutbox.kind, 'substitution'),
        ),
      );
    expect(queued.map((n) => [n.channel, n.mode]).sort()).toEqual([
      ['email', 'immediate'],
      ['push', 'immediate'],
    ]);
    const [mine] = (
      await s.otherTeacher.client.get(`/me/substitutions?from=${DAY}&to=${DAY}`)
    ).json();
    expect(mine).toMatchObject({ slot: 2, seenAt: null });
    let board = (await vice.client.get(`/cover/dashboard?date=${DAY}`)).json();
    expect(board.covered[0].seenAt).toBeNull();
    expect(error(await busy.client.post(`/substitutions/${mine.id}/seen`))).toEqual([
      404,
      'substitution_not_found',
    ]);
    await created(s.otherTeacher.client.post(`/substitutions/${mine.id}/seen`));
    board = (await vice.client.get(`/cover/dashboard?date=${DAY}`)).json();
    expect(board.covered[0].seenAt).not.toBeNull();
    const seenAt = board.covered[0].seenAt;
    await created(s.otherTeacher.client.post(`/substitutions/${mine.id}/seen`));
    board = (await vice.client.get(`/cover/dashboard?date=${DAY}`)).json();
    expect(board.covered[0].seenAt).toBe(seenAt);
  });

  it('shows the owed minutes still open with their two-month deadline, expired when past', async () => {
    const debtor = await addMember(s, 'teacher', 'Prof. Debitrice');
    const today = todayInItaly();
    const owed = (date: string, minutes: number) =>
      created(
        s.secretary.post('/hour-bank-entries', {
          teacherId: debtor.userId,
          date,
          kind: 'owed',
          minutes,
          note: 'Permesso breve',
        }),
      );
    await owed(addDays(today, -90), 60);
    await owed(addDays(today, -10), 30);
    const bank = (await debtor.client.get(`/teachers/${debtor.userId}/hour-bank`)).json();
    expect(bank.balance).toBe(90);
    expect(
      bank.owed.map((o: { remaining: number; expired: boolean }) => [o.remaining, o.expired]),
    ).toEqual([
      [60, true],
      [30, false],
    ]);
  });

  // TEST-1: who must be refused.
  it('keeps staff absences, the hour bank and the assignment to who handles them', async () => {
    expect(error(await s.teacher.client.get(`/staff-absences?from=${DAY}&to=${DAY}`))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      error(
        await s.teacher.client.post('/hour-bank-entries', {
          teacherId: s.teacher.userId,
          date: '2026-10-20',
          kind: 'owed',
          minutes: 30,
          note: 'Permesso breve',
        }),
      ),
    ).toEqual([403, 'role_required']);
    const teachings = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    const assign = {
      teachingId: teachings[0].id,
      date: DAY,
      slot: 3,
      substituteId: busy.userId,
      recovers: false,
    };
    expect(error(await s.teacher.client.post('/cover/assign', assign))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await s.secretary.post('/cover/assign', assign))).toEqual([403, 'role_required']);
  });
});

/** SUB-3: the hours already given stay on the dashboard; a contested hour; nobody free. */
describe.skipIf(!HAS_TEST_DATABASE)('cover dashboard: given, contested, nobody free', () => {
  let h: Harness;
  let s: SchoolFixture;
  let vice: { userId: string; client: Client };
  let rossiPost: string;
  const dashboard = async () => (await vice.client.get(`/cover/dashboard?date=${DAY}`)).json();

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    vice = await addMember(s, 'vice_principal', 'Vicepreside');
    const busy = await addMember(s, 'teacher', 'Prof. Occupato');
    rossiPost = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json()[0].id;
    const busyPost = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: busy.userId,
        classGroupId: s.otherClassId,
        subjectId: s.otherSubjectId,
      }),
    );
    for (const teachingId of [rossiPost, busyPost])
      await created(
        s.secretary.post('/timetable-entries', {
          teachingId,
          weekday: 4,
          slot: 2,
          validFrom: '2026-09-01',
        }),
      );
    // Both teachers of the 2nd hour are away: one colleague is free for both classes.
    for (const userId of [s.teacher.userId, busy.userId])
      await created(
        s.secretary.post('/staff-absences', {
          userId,
          kind: 'illness',
          startsOn: DAY,
          endsOn: DAY,
          fromSlot: 2,
          toSlot: 2,
        }),
      );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('flags two hours with one free teacher as contested', async () => {
    const { uncovered, covered } = await dashboard();
    expect(covered).toEqual([]);
    expect(
      uncovered.map((u: { className: string; contested: boolean; candidates: unknown[] }) => [
        u.className,
        u.contested,
        u.candidates.length,
      ]),
    ).toEqual([
      ['4ª B', true, 1],
      ['5ª A', true, 1],
    ]);
  });

  it('keeps the given hour with its substitute; the other, with nobody left, goes first', async () => {
    await created(
      vice.client.post('/cover/assign', {
        teachingId: rossiPost,
        date: DAY,
        slot: 2,
        substituteId: s.otherTeacher.userId,
      }),
    );
    const { uncovered, covered } = await dashboard();
    expect(covered).toMatchObject([
      { className: '4ª B', slot: 2, substituteId: s.otherTeacher.userId },
    ]);
    expect(uncovered).toMatchObject([{ className: '5ª A', contested: false, candidates: [] }]);
  });

  it('takes the hour back with a reason: uncovered again, the recovered minutes owed again', async () => {
    const [given] = (await dashboard()).covered;
    expect(
      error(await vice.client.post(`/substitutions/${given.substitutionId}/cancel`, {})),
    ).toEqual([400, 'validation_failed']);
    await created(
      vice.client.post(`/substitutions/${given.substitutionId}/cancel`, {
        reason: 'Scelto un altro collega',
      }),
    );
    const { uncovered, covered } = await dashboard();
    expect(covered).toEqual([]);
    expect(uncovered.map((u: { className: string }) => u.className)).toEqual(['4ª B', '5ª A']);

    // A substitution that recovered owed minutes gives them back when taken back.
    await created(
      s.secretary.post('/hour-bank-entries', {
        teacherId: s.otherTeacher.userId,
        date: '2026-10-20',
        kind: 'owed',
        minutes: 60,
        note: 'Permesso breve',
      }),
    );
    const again = await created(
      vice.client.post('/cover/assign', {
        teachingId: rossiPost,
        date: DAY,
        slot: 2,
        substituteId: s.otherTeacher.userId,
        recovers: true,
      }),
    );
    const balance = async () =>
      (await s.secretary.get(`/teachers/${s.otherTeacher.userId}/hour-bank`)).json().balance;
    expect(await balance()).toBe(0);
    await created(
      vice.client.post(`/substitutions/${again}/cancel`, { reason: 'Errore di assegnazione' }),
    );
    expect(await balance()).toBe(60);
  });
});

/** SUB-5: support teachers (sostegno) in the cover dashboard. */
describe.skipIf(!HAS_TEST_DATABASE)('cover dashboard: support teachers', () => {
  // A Thursday already gone: the roll call of the followed student can be recorded.
  const PAST = '2026-10-22';
  let h: Harness;
  let s: SchoolFixture;
  let vice: { userId: string; client: Client };
  let support: { userId: string; client: Client };
  let otherSupport: { userId: string; client: Client };
  let busy: { userId: string; client: Client };
  let busyPost: string;
  type Hour = {
    className: string;
    slot: number;
    supportPost: boolean;
    candidates: {
      teacherId: string;
      supportInClass: boolean;
      followedStudentAbsent: boolean;
      reasons: string[];
    }[];
  };
  const hours = async (date: string): Promise<Hour[]> =>
    (await vice.client.get(`/cover/dashboard?date=${date}`)).json().uncovered;
  const absent = (userId: string, date: string, slot: number) =>
    created(
      s.secretary.post('/staff-absences', {
        userId,
        kind: 'illness',
        startsOn: date,
        endsOn: date,
        fromSlot: slot,
        toSlot: slot,
      }),
    );

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    vice = await addMember(s, 'vice_principal', 'Vicepreside');
    support = await addMember(s, 'teacher', 'Prof. Sostegno');
    otherSupport = await addMember(s, 'teacher', 'Prof. Sostegno Due');
    busy = await addMember(s, 'teacher', 'Prof. Occupato');
    const post = (teacherId: string, classGroupId: string, subjectId: string, kind?: string) =>
      created(
        s.secretary.post('/teachings', {
          schoolYearId: s.yearId,
          teacherId,
          classGroupId,
          subjectId,
          ...(kind ? { kind } : {}),
        }),
      );
    const hour = (teachingId: string, slot: number) =>
      created(
        s.secretary.post('/timetable-entries', {
          teachingId,
          weekday: 4,
          slot,
          validFrom: '2026-09-01',
        }),
      );
    const rossiPost = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json()[0].id;
    const supportPost = await post(support.userId, s.classId, s.subjectId, 'support');
    await post(otherSupport.userId, s.otherClassId, s.otherSubjectId, 'support');
    busyPost = await post(busy.userId, s.otherClassId, s.otherSubjectId);
    // 4ª B: Rossi with the support teacher in the 2nd and 3rd hour; 5ª A: Occupato in the 2nd.
    for (const slot of [2, 3]) {
      await hour(rossiPost, slot);
      await hour(supportPost, slot);
    }
    await hour(busyPost, 2);
    await created(
      s.secretary.post('/staff-availability', {
        teacherId: s.otherTeacher.userId,
        weekday: 4,
        slot: 3,
        validFrom: '2026-09-01',
      }),
    );
    // Giulia Verdi, of 4ª B, has a PEI: the support teacher is there for her.
    await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pei',
        schoolYearId: s.yearId,
        sections: { quadro_informativo: { text: 'Testo di prova' } },
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('does not count the support teacher in co-presence as covering the hour', async () => {
    await absent(s.teacher.userId, DAY, 2);
    const [hour] = await hours(DAY);
    expect(hour).toMatchObject({ className: '4ª B', slot: 2, supportPost: false });
    const inClass = hour?.candidates.find((c) => c.teacherId === support.userId);
    expect(inClass).toMatchObject({
      supportInClass: true,
      followedStudentAbsent: false,
      reasons: expect.arrayContaining(['support_in_class']),
    });
    expect(inClass?.reasons).not.toContain('extra_hour');
    // The support teacher in 4ª B is not free for another class.
    await absent(busy.userId, DAY, 2);
    const fifth = (await hours(DAY)).find((u) => u.className === '5ª A');
    expect(fifth?.candidates.map((c) => c.teacherId)).not.toContain(support.userId);
  });

  it('frees the support teacher when the followed student is absent, for any class', async () => {
    await absent(s.teacher.userId, PAST, 2);
    await absent(busy.userId, PAST, 2);
    await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: PAST,
        kind: 'absence',
      }),
    );
    const list = await hours(PAST);
    for (const className of ['4ª B', '5ª A']) {
      const hour = list.find((u) => u.className === className);
      const freed = hour?.candidates.find((c) => c.teacherId === support.userId);
      expect(freed).toMatchObject({ supportInClass: false, followedStudentAbsent: true });
      expect(freed?.reasons).toContain('followed_student_absent');
    }
    // The reasons say only that: never who the student is.
    expect(JSON.stringify(list)).not.toContain('Verdi');
    // The dashboard's choice is accepted although the hour is in their timetable.
    await created(
      vice.client.post('/cover/assign', {
        teachingId: busyPost,
        date: PAST,
        slot: 2,
        substituteId: support.userId,
      }),
    );
  });

  it('puts the other support teachers first when the support teacher is absent', async () => {
    await absent(support.userId, DAY, 3);
    const hour = (await hours(DAY)).find((u) => u.slot === 3);
    // Rossi is in class, but the student is left without support: the hour is to cover.
    expect(hour).toMatchObject({ className: '4ª B', supportPost: true });
    expect(hour?.candidates[0]).toMatchObject({
      teacherId: otherSupport.userId,
      reasons: expect.arrayContaining(['support_teacher']),
    });
    // Ahead of a colleague at disposal.
    const ids = hour?.candidates.map((c) => c.teacherId) ?? [];
    expect(ids.indexOf(otherSupport.userId)).toBeLessThan(ids.indexOf(s.otherTeacher.userId));
  });
});
