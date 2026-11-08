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

// A Thursday (ISO weekday 4).
const DAY = '2026-11-05';

type Hour = {
  teachingId: string;
  className: string;
  slot: number;
  lateEntry: boolean;
  earlyExit: boolean;
  contested: boolean;
  candidates: { teacherId: string; displayName: string }[];
  anticipations: { teacherId: string; displayName: string; movedSlot: number }[];
};

/**
 * Anticipations, late entries and early exits on the cover dashboard (SUB-6). 4ª B: Rossi (absent)
 * in the 1st and 3rd hour, Seconda in the 2nd, Ultima in the 4th and last, a support teacher with
 * Rossi in the 1st. 5ª A: Bianchi (absent) in the 1st and 4th.
 */
describe.skipIf(!HAS_TEST_DATABASE)('anticipations, late entries and early exits', () => {
  let h: Harness;
  let s: SchoolFixture;
  let vice: { userId: string; client: Client };
  let ultima: { userId: string; client: Client };
  let support: { userId: string; client: Client };
  let rossiPost: string;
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
  const board = async () => (await vice.client.get(`/cover/dashboard?date=${DAY}`)).json();
  const open = async (className: string, slot: number): Promise<Hour | undefined> =>
    (await board()).uncovered.find((u: Hour) => u.className === className && u.slot === slot);

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    vice = await addMember(s, 'vice_principal', 'Vicepreside');
    const [rossi] = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    rossiPost = rossi.id;
    await hour(rossiPost, 1);
    await hour(rossiPost, 3);
    const seconda = await addMember(s, 'teacher', 'Prof. Seconda');
    await hour(await post(seconda.userId, s.classId, s.otherSubjectId), 2);
    ultima = await addMember(s, 'teacher', 'Prof. Ultima');
    await hour(await post(ultima.userId, s.classId, s.otherSubjectId), 4);
    support = await addMember(s, 'teacher', 'Prof. Sostegno');
    await hour(await post(support.userId, s.classId, s.subjectId, 'support'), 1);
    const bianchi = await post(s.otherTeacher.userId, s.otherClassId, s.subjectId);
    await hour(bianchi, 1);
    await hour(bianchi, 4);
    for (const userId of [s.teacher.userId, s.otherTeacher.userId])
      await created(
        s.secretary.post('/staff-absences', {
          userId,
          kind: 'illness',
          startsOn: DAY,
          endsOn: DAY,
        }),
      );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('offers a late entry in the first hour, an anticipation by who has the last one', async () => {
    expect(await open('4ª B', 1)).toMatchObject({ lateEntry: true, earlyExit: false });
    const third = await open('4ª B', 3);
    expect(third).toMatchObject({ lateEntry: false, earlyExit: false });
    expect(third?.anticipations).toEqual([
      expect.objectContaining({
        teacherId: ultima.userId,
        displayName: 'Prof. Ultima',
        movedSlot: 4,
      }),
    ]);
    // In a group apart: the candidates and «contested» are the same as without it.
    expect(third?.candidates.map((c) => c.displayName)).toContain('Prof. Ultima');
    expect(await open('5ª A', 4)).toMatchObject({ lateEntry: false, earlyExit: true });
  });

  it("follows the school's choice, and only the presidenza changes it", async () => {
    const defaults = (await vice.client.get('/school/cover-options-settings')).json();
    expect(defaults).toEqual({
      anticipations: true,
      lateEntries: true,
      earlyExits: true,
      notifyFamilies: true,
    });
    const off = { ...defaults, anticipations: false, lateEntries: false };
    expect(error(await s.teacher.client.post('/school/cover-options-settings', off))[0]).toBe(403);
    expect((await vice.client.post('/school/cover-options-settings', off)).statusCode).toBe(201);
    expect((await open('4ª B', 3))?.anticipations).toEqual([]);
    expect(await open('4ª B', 1)).toMatchObject({ lateEntry: false });
    expect(
      error(
        await vice.client.post('/cover/resolve', {
          teachingId: rossiPost,
          date: DAY,
          slot: 1,
          kind: 'late_entry',
        }),
      ),
    ).toEqual([422, 'class_change_off']);
    expect((await vice.client.post('/school/cover-options-settings', defaults)).statusCode).toBe(
      201,
    );
  });

  it('refuses an early exit that is not the last hour and an anticipation by someone else', async () => {
    expect(
      error(
        await vice.client.post('/cover/resolve', {
          teachingId: rossiPost,
          date: DAY,
          slot: 1,
          kind: 'early_exit',
        }),
      ),
    ).toEqual([422, 'not_last_hour']);
    expect(
      error(
        await vice.client.post('/cover/anticipate', {
          teachingId: rossiPost,
          date: DAY,
          slot: 3,
          substituteId: support.userId,
        }),
      ),
    ).toEqual([422, 'not_anticipation']);
  });

  it('a late entry solves the hour, frees who was in co-presence and tells the family', async () => {
    const id = await created(
      vice.client.post('/cover/resolve', {
        teachingId: rossiPost,
        date: DAY,
        slot: 1,
        kind: 'late_entry',
      }),
    );
    const day = await board();
    expect(day.resolved).toEqual([
      expect.objectContaining({ className: '4ª B', slot: 1, kind: 'late_entry', classEventId: id }),
    ]);
    expect(day.classChanges).toEqual([
      expect.objectContaining({ className: '4ª B', kind: 'late_entry', atSlot: 2 }),
    ]);
    // The support teacher of the 1st hour is free for the other class.
    expect((await open('5ª A', 1))?.candidates.map((c) => c.displayName)).toContain(
      'Prof. Sostegno',
    );
    const notices = (await s.parent.client.get('/me/communications')).json();
    expect(notices[0]).toMatchObject({
      title: 'Entrata posticipata della 4ª B il 05/11/2026',
      classGroupId: s.classId,
    });
    expect(notices[0].body).not.toContain('Rossi');
  });

  it('an anticipation gives the hour, the class leaves an hour earlier, and comes back', async () => {
    const id = await created(
      vice.client.post('/cover/anticipate', {
        teachingId: rossiPost,
        date: DAY,
        slot: 3,
        substituteId: ultima.userId,
      }),
    );
    const day = await board();
    expect(day.covered).toContainEqual(
      expect.objectContaining({
        substitutionId: id,
        slot: 3,
        kind: 'anticipation',
        movedSlot: 4,
      }),
    );
    expect(day.classChanges).toContainEqual(
      expect.objectContaining({ className: '4ª B', kind: 'early_exit', fromSlot: 4, atSlot: 3 }),
    );
    // Who anticipated is not proposed in the hour they left.
    expect((await open('5ª A', 4))?.candidates.map((c) => c.displayName)).not.toContain(
      'Prof. Ultima',
    );
    const subs = (
      await vice.client.get(`/classes/${s.classId}/substitutions?from=${DAY}&to=${DAY}`)
    ).json();
    expect(subs).toContainEqual(
      expect.objectContaining({ id, kind: 'anticipation', movedSlot: 4 }),
    );
    const exit = day.classChanges.find((c: { kind: string }) => c.kind === 'early_exit');
    expect(
      error(await vice.client.post(`/class-events/${exit.classEventId}/cancel`, { reason: 'No' })),
    ).toEqual([422, 'class_event_of_anticipation']);
    const notices = (await s.parent.client.get('/me/communications')).json();
    expect(notices[0].title).toBe('Uscita anticipata della 4ª B il 05/11/2026');

    // Taken back: the class stays until the end, the notice is withdrawn.
    expect(
      (await vice.client.post(`/substitutions/${id}/cancel`, { reason: 'Rientra il docente' }))
        .statusCode,
    ).toBe(201);
    const back = await board();
    expect(back.classChanges.map((c: { kind: string }) => c.kind)).toEqual(['late_entry']);
    expect((await open('4ª B', 3))?.anticipations.map((a) => a.teacherId)).toEqual([ultima.userId]);
    const after = (await s.parent.client.get('/me/communications')).json();
    expect(
      after.find((n: { title: string }) => n.title.startsWith('Uscita'))?.cancellation,
    ).not.toBeNull();
  });
});
