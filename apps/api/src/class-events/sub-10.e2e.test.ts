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

/** The next school day from tomorrow (Monday to Friday): family requests cannot be in the past. */
function nextSchoolDay(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
const DAY = nextSchoolDay();
const WEEKDAY = ((new Date(`${DAY}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;

type Row = {
  studentId: string;
  status: string;
  reason: string;
  away: string | null;
  guardianName: string | null;
  vistoAt: string | null;
  paperVisto: { id: string; recordedBy: string } | null;
};

/**
 * Who leaves when the class leaves early (SUB-10, the rule of 24/11): 4ª B has Rossi in the 1st
 * and 2nd hour, Terza in the 3rd; Terza is absent and the presidenza lets the class leave after
 * the 2nd hour (10:00). Giulia (minor, her mother reads the notice), Marco (of age), Anna (minor,
 * visto on the diary), Luca (minor, his father asked the exit at 9:30 that day).
 */
describe.skipIf(!HAS_TEST_DATABASE)('class early exit: who may leave (SUB-10)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let other: SchoolFixture;
  let vice: { userId: string; client: Client };
  let terza: { userId: string; client: Client };
  let exitId: string;
  let marco: string;
  let anna: string;
  let luca: string;
  let rossiPost: string;
  const student = async (givenName: string, birthDate: string) => {
    const id = await created(
      s.secretary.post('/students', { givenName, familyName: 'Neri', birthDate }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: id,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
    return id;
  };
  const hour = (teachingId: string, slot: number) =>
    created(
      s.secretary.post('/timetable-entries', {
        teachingId,
        weekday: WEEKDAY,
        slot,
        validFrom: '2026-09-01',
      }),
    );
  const clearance = async (client: Client = s.teacher.client) =>
    (await client.get(`/classes/${s.classId}/early-exit-clearance?date=${DAY}`)).json();
  const rowOf = async (studentId: string): Promise<Row> =>
    (await clearance()).students.find((r: Row) => r.studentId === studentId);

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    other = await setUpSchool(h);
    vice = await addMember(s, 'vice_principal', 'Vicepreside');
    const [rossi] = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    rossiPost = rossi.id;
    await hour(rossi.id, 1);
    await hour(rossi.id, 2);
    terza = await addMember(s, 'teacher', 'Prof. Terza');
    const terzaPost = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: terza.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    await hour(terzaPost, 3);
    for (const [slot, startsAt, endsAt] of [
      [1, '08:00', '09:00'],
      [2, '09:00', '10:00'],
      [3, '10:00', '11:00'],
    ] as const)
      await created(
        s.secretary.post('/slot-times', { slot, startsAt, endsAt, validFrom: '2026-09-01' }),
      );
    marco = await student('Marco', '2007-01-20');
    anna = await student('Anna', '2011-05-02');
    luca = await student('Luca', '2011-06-09');
    const father = await addMember(s, 'guardian', 'Papà Neri');
    await created(
      s.secretary.post('/guardianships', {
        studentId: luca,
        userId: father.userId,
        relationship: 'father',
      }),
    );
    await created(
      father.client.post(`/students/${luca}/early-exit-requests`, {
        date: DAY,
        clockTime: '09:30',
      }),
    );
    exitId = await created(
      vice.client.post('/class-events', {
        classGroupId: s.classId,
        date: DAY,
        kind: 'early_exit',
        fromSlot: 3,
        toSlot: 3,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts with the visto asked of minors, in the register or on paper, and refusing', async () => {
    expect((await vice.client.get('/school/class-exit-clearance-settings')).json()).toEqual({
      requireVisto: true,
      vistoChannel: 'both',
      withoutVisto: 'refuse',
    });
  });

  it('lists every student with the clearance and keeps minors without the visto', async () => {
    const view = await clearance();
    expect(view).toMatchObject({
      classEventId: exitId,
      leavesAfterSlot: 2,
      leavesAt: '10:00',
      requireVisto: true,
    });
    expect(view.noticeId).toMatch(/^com_/);
    expect(view.students).toHaveLength(4);
    expect(await rowOf(s.studentId)).toMatchObject({ status: 'must_stay', reason: 'no_visto' });
    expect(await rowOf(marco)).toMatchObject({ status: 'may_leave', reason: 'adult' });
    expect(await rowOf(luca)).toMatchObject({ status: 'may_leave', reason: 'family_request' });
    expect(await rowOf(anna)).toMatchObject({ status: 'must_stay' });
  });

  it('lets a minor leave once a guardian took the visto in the register', async () => {
    const { noticeId } = await clearance();
    expect((await s.parent.client.post(`/communications/${noticeId}/read`, {})).statusCode).toBe(
      201,
    );
    const row = await rowOf(s.studentId);
    expect(row).toMatchObject({
      status: 'may_leave',
      reason: 'family_visto',
      guardianName: 'Mamma Verdi',
    });
    expect(row.vistoAt).not.toBeNull();
  });

  it('records the visto on the diary, once, cancelled with a reason and never deleted', async () => {
    const id = await created(
      s.teacher.client.post(`/class-events/${exitId}/paper-vistos`, { studentId: anna }),
    );
    expect(id).toMatch(/^cxv_/);
    expect(await rowOf(anna)).toMatchObject({
      status: 'may_leave',
      reason: 'family_visto_on_paper',
      paperVisto: { id, recordedBy: s.teacher.userId },
    });
    expect(
      error(
        await s.teacher.client.post(`/class-events/${exitId}/paper-vistos`, { studentId: anna }),
      ),
    ).toEqual([422, 'already_marked']);
    expect(
      error(
        await s.teacher.client.post(`/class-events/${exitId}/paper-vistos`, { studentId: marco }),
      ),
    ).toEqual([422, 'visto_not_needed']);
    expect(
      (
        await s.teacher.client.post(`/class-events/${exitId}/paper-vistos/${anna}/cancel`, {
          reason: 'Era il diario di un altro',
        })
      ).statusCode,
    ).toBe(201);
    expect(await rowOf(anna)).toMatchObject({ status: 'must_stay', paperVisto: null });
    expect(
      error(
        await s.teacher.client.post(`/class-events/${exitId}/paper-vistos/${anna}/cancel`, {
          reason: 'Di nuovo',
        }),
      ),
    ).toEqual([404, 'paper_visto_not_found']);
    const principal = await addMember(s, 'principal', 'Preside');
    const log = await principal.client.get('/audit-log?action=class_exit_paper_visto&limit=50');
    expect(log.statusCode).toBe(200);
    expect(log.json().items.map((e: { action: string }) => e.action)).toEqual(
      expect.arrayContaining(['class_exit_paper_visto.create', 'class_exit_paper_visto.cancel']),
    );
  });

  it('refuses the exit of a minor without clearance with the class, or warns by choice', async () => {
    const exit = (studentId: string) =>
      s.teacher.client.post('/attendance-events', {
        studentId,
        date: DAY,
        kind: 'early_exit',
        clockTime: '10:00',
        authorisation: { kind: 'teacher' },
      });
    expect(error(await exit(anna))).toEqual([422, 'exit_clearance_missing']);
    const giulia = await exit(s.studentId);
    expect(giulia.statusCode).toBe(201);
    expect(giulia.json().warning).toBeUndefined();
    // Before the class leaves it is an ordinary exit.
    const early = await s.teacher.client.post('/attendance-events', {
      studentId: anna,
      date: DAY,
      kind: 'early_exit',
      clockTime: '08:30',
      authorisation: { kind: 'teacher' },
    });
    expect(early.statusCode).toBe(201);
    await s.teacher.client.post(`/attendance-events/${early.json().id}/cancel`, {
      reason: 'Prova',
    });
    expect(
      (
        await vice.client.post('/school/class-exit-clearance-settings', {
          requireVisto: true,
          vistoChannel: 'both',
          withoutVisto: 'warn',
        })
      ).statusCode,
    ).toBe(201);
    const warned = await exit(anna);
    expect(warned.statusCode).toBe(201);
    expect(warned.json().warning).toBe('exit_clearance_missing');
  });

  it('takes the diary only where the school takes paper; the presidenza chooses', async () => {
    expect(
      error(
        await s.teacher.client.post('/school/class-exit-clearance-settings', {
          requireVisto: false,
          vistoChannel: 'both',
          withoutVisto: 'refuse',
        }),
      )[0],
    ).toBe(403);
    await vice.client.post('/school/class-exit-clearance-settings', {
      requireVisto: true,
      vistoChannel: 'register',
      withoutVisto: 'refuse',
    });
    expect(
      error(
        await s.teacher.client.post(`/class-events/${exitId}/paper-vistos`, { studentId: anna }),
      ),
    ).toEqual([422, 'paper_not_used']);
    await vice.client.post('/school/class-exit-clearance-settings', {
      requireVisto: false,
      vistoChannel: 'both',
      withoutVisto: 'refuse',
    });
    expect(await rowOf(anna)).toMatchObject({ status: 'may_leave', reason: 'not_required' });
    await vice.client.post('/school/class-exit-clearance-settings', {
      requireVisto: true,
      vistoChannel: 'both',
      withoutVisto: 'refuse',
    });
  });

  it('shows the clearance to who keeps the class that day, and nothing to anyone else', async () => {
    expect((await clearance(terza.client)).students).toHaveLength(4);
    expect((await clearance(s.secretary)).students).toHaveLength(4);
    expect(
      error(
        await s.otherTeacher.client.get(`/classes/${s.classId}/early-exit-clearance?date=${DAY}`),
      ),
    ).toEqual([403, 'not_your_class']);
    expect(
      (await s.parent.client.get(`/classes/${s.classId}/early-exit-clearance?date=${DAY}`))
        .statusCode,
    ).toBe(403);
    // A student never sees who of the class may leave.
    const pupil = await addMember(s, 'student', 'Giulia Verdi');
    await created(s.secretary.post(`/students/${s.studentId}/account`, { email: pupil.email }));
    expect(
      (await pupil.client.get(`/classes/${s.classId}/early-exit-clearance?date=${DAY}`)).statusCode,
    ).toBe(403);
    // The substitute of an hour of the class that day keeps its register: they see it.
    const substitute = await addMember(s, 'teacher', 'Prof. Supplente');
    expect(
      error(await substitute.client.get(`/classes/${s.classId}/early-exit-clearance?date=${DAY}`)),
    ).toEqual([403, 'not_your_class']);
    await created(
      vice.client.post('/substitutions', {
        teachingId: rossiPost,
        date: DAY,
        slot: 1,
        substituteId: substitute.userId,
      }),
    );
    expect((await clearance(substitute.client)).students).toHaveLength(4);
    // Another school: RLS hides the class, its exit and its students.
    expect(await clearance(other.secretary)).toMatchObject({ classEventId: null, students: [] });
    expect(
      error(
        await other.secretary.post(`/class-events/${exitId}/paper-vistos`, { studentId: anna }),
      ),
    ).toEqual([404, 'class_event_not_found']);
  });

  it('takes the visto only on the exit that holds', async () => {
    const earlier = await created(
      vice.client.post('/class-events', {
        classGroupId: s.classId,
        date: DAY,
        kind: 'early_exit',
        fromSlot: 2,
        toSlot: 2,
      }),
    );
    expect(
      error(
        await s.teacher.client.post(`/class-events/${exitId}/paper-vistos`, { studentId: anna }),
      ),
    ).toEqual([422, 'class_change_superseded']);
    const view = await clearance();
    expect(view).toMatchObject({ classEventId: earlier, leavesAfterSlot: 1, leavesAt: '09:00' });
    // The mother's visto was for the earlier hour: the new notice asks it again.
    expect(await rowOf(s.studentId)).toMatchObject({ status: 'must_stay' });
    // The father's request at 9:30 no longer covers a class leaving at 9:00.
    expect(await rowOf(luca)).toMatchObject({ status: 'must_stay' });
  });

  it('counts the visto of the notice the families have now, also after a later exit', async () => {
    const before = await clearance();
    expect(
      (await s.parent.client.post(`/communications/${before.noticeId}/read`, {})).statusCode,
    ).toBe(201);
    expect(await rowOf(s.studentId)).toMatchObject({ status: 'may_leave', reason: 'family_visto' });
    // A second absent teacher, a later hour: the class still leaves at 9:00, with a new notice.
    const later = await created(
      vice.client.post('/class-events', {
        classGroupId: s.classId,
        date: DAY,
        kind: 'early_exit',
        fromSlot: 3,
        toSlot: 3,
      }),
    );
    const view = await clearance();
    expect(view).toMatchObject({ classEventId: later, leavesAfterSlot: 1, leavesAt: '09:00' });
    expect(view.noticeId).toMatch(/^com_/);
    expect(view.noticeId).not.toBe(before.noticeId);
    // The notice she read is withdrawn: its visto no longer counts, the new one is asked.
    expect(await rowOf(s.studentId)).toMatchObject({ status: 'must_stay', reason: 'no_visto' });
    expect(
      (await s.parent.client.post(`/communications/${view.noticeId}/read`, {})).statusCode,
    ).toBe(201);
    expect(await rowOf(s.studentId)).toMatchObject({ status: 'may_leave', reason: 'family_visto' });
    // The diary goes on the exit that carries the standing notice, not on the earlier one.
    expect(
      error(
        await s.teacher.client.post(`/class-events/${before.classEventId}/paper-vistos`, {
          studentId: anna,
        }),
      ),
    ).toEqual([422, 'class_change_superseded']);
    expect(
      await created(
        s.teacher.client.post(`/class-events/${later}/paper-vistos`, { studentId: anna }),
      ),
    ).toMatch(/^cxv_/);
  });

  it('never lists among those who stay a student absent that day or already gone', async () => {
    const sara = await student('Sara', '2011-02-11');
    await created(
      s.teacher.client.post('/attendance-events', { studentId: sara, date: DAY, kind: 'absence' }),
    );
    expect(await rowOf(sara)).toMatchObject({ status: 'must_stay', away: 'absent' });
    // Giulia left at 10:00 with her own exit, earlier in this file.
    expect(await rowOf(s.studentId)).toMatchObject({ away: 'left' });
    expect(await rowOf(luca)).toMatchObject({ away: null });
  });

  it('counts a family request only if not refused and asked by a guardian who still may act', async () => {
    const principal = await addMember(s, 'principal', 'Preside');
    const withRequest = async (givenName: string) => {
      const id = await student(givenName, '2011-04-04');
      const guardian = await addMember(s, 'guardian', `Genitore di ${givenName}`);
      const link = await created(
        s.secretary.post('/guardianships', {
          studentId: id,
          userId: guardian.userId,
          relationship: 'mother',
        }),
      );
      const request = await created(
        guardian.client.post(`/students/${id}/early-exit-requests`, {
          date: DAY,
          clockTime: '08:30',
        }),
      );
      return { id, guardian, link, request };
    };
    const pietro = await withRequest('Pietro');
    const elena = await withRequest('Elena');
    // Still waiting for a decision: the family asked, it counts.
    expect(await rowOf(pietro.id)).toMatchObject({ status: 'may_leave', reason: 'family_request' });
    expect(await rowOf(elena.id)).toMatchObject({ status: 'may_leave', reason: 'family_request' });
    expect(
      (
        await principal.client.post(`/early-exit-requests/${pietro.request}/refuse`, {
          reason: 'Serve il genitore di persona',
        })
      ).statusCode,
    ).toBe(201);
    expect(await rowOf(pietro.id)).toMatchObject({ status: 'must_stay', reason: 'no_visto' });
    // A new notice reaches Elena's mother too; she takes the visto, then a court excludes her.
    await created(
      vice.client.post('/class-events', {
        classGroupId: s.classId,
        date: DAY,
        kind: 'early_exit',
        fromSlot: 3,
        toSlot: 3,
      }),
    );
    const { noticeId } = await clearance();
    expect(
      (await elena.guardian.client.post(`/communications/${noticeId}/read`, {})).statusCode,
    ).toBe(201);
    expect(await rowOf(elena.id)).toMatchObject({ status: 'may_leave', reason: 'family_visto' });
    await created(
      s.secretary.post(`/guardianships/${elena.link}/deny-access`, {
        reason: 'Decreto del tribunale',
      }),
    );
    // Neither her visto nor her request counts any more.
    expect(await rowOf(elena.id)).toMatchObject({ status: 'must_stay', reason: 'no_visto' });
  });
});
