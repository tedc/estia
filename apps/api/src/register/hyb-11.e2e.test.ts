import { auditLog, memberships, teachings } from '@registro/db';
import { newId } from '@registro/domain';
import { eq, inArray } from 'drizzle-orm';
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

// A Wednesday (ISO weekday 3), already past.
const DAY = '2026-10-21';

type Hour = {
  slot: number;
  teacherId: string;
  subjectId: string;
  lessonId: string | null;
  inTimetable: boolean;
  registerSignedAt: string | null;
  paperSignature: { id: string; recordedBy: string } | null;
  progress: { where: string | null; askInRegister: boolean; signOnPaper: boolean };
};

/**
 * The class register on paper (HYB-11): the day's sheet, an hour «firmata sul foglio» recorded by
 * the office and cancelled with a reason, the register signature that stays possible and wins;
 * the roll call at the assembly point, saved with who is missing and summed up for the presidenza.
 */
describe.skipIf(!HAS_TEST_DATABASE)('class register on paper', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const sheet = async () =>
    (await s.secretary.get(`/classes/${s.classId}/day-sheet?date=${DAY}`)).json() as {
      channel: string;
      signatures: boolean;
      sheetId: string | null;
      hours: Hour[];
      students: { studentId: string }[];
    };
  const hour = async (slot: number) => (await sheet()).hours.find((x) => x.slot === slot);
  const settings = (lessonSignature: string, evacuationRollCall: string) =>
    created(
      principal.client.post('/school/paper-register-settings', {
        lessonSignature,
        evacuationRollCall,
      }),
    );
  const paperSign = (client: Client, slot = 2) =>
    client.post(`/classes/${s.classId}/paper-signatures`, {
      date: DAY,
      slot,
      teacherId: s.teacher.userId,
      subjectId: s.subjectId,
    });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    const posts = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    ids.post = posts.find((p: { subjectId: string }) => p.subjectId === s.subjectId).id;
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: ids.post,
        weekday: 3,
        slot: 2,
        validFrom: '2026-09-01',
      }),
    );
    ids.second = await created(
      s.secretary.post('/students', {
        givenName: 'Marco',
        familyName: 'Neri',
        birthDate: '2010-05-02',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.second,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts with the register only: the sheet is a plain list, paper records are refused', async () => {
    expect((await principal.client.get('/school/paper-register-settings')).json()).toEqual({
      lessonSignature: 'register',
      evacuationRollCall: 'both',
    });
    const day = await sheet();
    expect(day).toMatchObject({ channel: 'register', signatures: false, sheetId: null });
    expect(day.students).toHaveLength(2);
    expect(day.hours).toMatchObject([
      {
        slot: 2,
        teacherId: s.teacher.userId,
        inTimetable: true,
        registerSignedAt: null,
        progress: { where: null, askInRegister: true, signOnPaper: false },
      },
    ]);
    expect(error(await paperSign(s.secretary))).toEqual([422, 'paper_not_used']);
  });

  it('lets only the presidenza choose paper', async () => {
    expect(
      error(
        await s.secretary.post('/school/paper-register-settings', {
          lessonSignature: 'both',
          evacuationRollCall: 'both',
        }),
      ),
    ).toEqual([403, 'role_required']);
    await settings('both', 'both');
    expect(await sheet()).toMatchObject({ channel: 'both', signatures: true });
  });

  it('records «firmata sul foglio» once, counted signed, and cancelled with a reason', async () => {
    expect(error(await paperSign(s.teacher.client))).toEqual([403, 'role_required']);
    ids.mark = await created(paperSign(s.secretary));
    expect(ids.mark).toMatch(/^lps_/);
    expect(error(await paperSign(s.secretary))).toEqual([422, 'already_marked']);
    expect(await hour(2)).toMatchObject({
      paperSignature: { id: ids.mark },
      registerSignedAt: null,
      progress: { where: 'paper', askInRegister: false, signOnPaper: false },
    });
    // The office dashboard of the next day no longer lists the class as unsigned.
    const office = (await s.secretary.get('/office/today?date=2026-10-22')).json();
    expect(office.unsignedYesterday.classes).toEqual([]);

    const cancel = `/lesson-paper-signatures/${ids.mark}/cancel`;
    expect(error(await s.teacher.client.post(cancel, { reason: 'segnata per sbaglio' }))).toEqual([
      403,
      'role_required',
    ]);
    await created(s.secretary.post(cancel, { reason: 'segnata per sbaglio' }));
    expect(error(await s.secretary.post(cancel, { reason: 'segnata per sbaglio' }))).toEqual([
      404,
      'paper_signature_not_found',
    ]);
    expect((await hour(2))?.paperSignature).toBeNull();
    expect(
      (await s.secretary.get('/office/today?date=2026-10-22')).json().unsignedYesterday.classes,
    ).toHaveLength(1);
    ids.mark = await created(paperSign(s.secretary));
    const actions = await h.owner.db
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(inArray(auditLog.action, ['lesson.paper_sign', 'lesson.paper_sign_cancel']));
    expect(actions.map((a) => a.action).sort()).toEqual([
      'lesson.paper_sign',
      'lesson.paper_sign',
      'lesson.paper_sign_cancel',
    ]);
  });

  it('refuses a day still to come', async () => {
    expect(
      error(
        await s.secretary.post(`/classes/${s.classId}/paper-signatures`, {
          date: '2099-01-07',
          slot: 2,
          teacherId: s.teacher.userId,
          subjectId: s.subjectId,
        }),
      ),
    ).toEqual([422, 'future_day']);
  });

  it('refuses a teacher whose service had ended on that day', async () => {
    const former = await addMember(s, 'teacher', 'Prof. Gialli');
    await h.owner.db
      .update(memberships)
      .set({ endsOn: '2026-10-01' })
      .where(eq(memberships.userId, former.userId));
    expect(
      error(
        await s.secretary.post(`/classes/${s.classId}/paper-signatures`, {
          date: DAY,
          slot: 2,
          teacherId: former.userId,
          subjectId: s.subjectId,
        }),
      ),
    ).toEqual([422, 'not_staff']);
  });

  it('still lets the teacher sign in the register, and the register wins', async () => {
    await created(
      s.teacher.client.post('/lessons', {
        classGroupId: s.classId,
        subjectId: s.subjectId,
        date: DAY,
        slot: 2,
        topic: 'Il Barocco',
      }),
    );
    expect(await hour(2)).toMatchObject({
      lessonId: expect.any(String),
      registerSignedAt: expect.any(String),
      paperSignature: { id: ids.mark },
      progress: { where: 'register', signOnPaper: false },
    });
  });

  it('keeps the scan of the sheet for the office, readable by the class teachers', async () => {
    expect(
      error(await s.teacher.client.post(`/classes/${s.classId}/day-sheet`, { date: DAY })),
    ).toEqual([403, 'role_required']);
    const id = await created(s.secretary.post(`/classes/${s.classId}/day-sheet`, { date: DAY }));
    expect(await created(s.secretary.post(`/classes/${s.classId}/day-sheet`, { date: DAY }))).toBe(
      id,
    );
    expect((await sheet()).sheetId).toBe(id);
    const pdf = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');
    const query = `ownerKind=class_day_sheet&ownerId=${id}&filename=foglio.pdf`;
    expect(error(await s.teacher.client.postBytes(`/attachments?${query}`, pdf))).toEqual([
      403,
      'attachment_access_denied',
    ]);
    expect((await s.secretary.postBytes(`/attachments?${query}`, pdf)).statusCode).toBe(201);
    const listed = (
      await s.teacher.client.get(`/attachments?ownerKind=class_day_sheet&ownerId=${id}`)
    ).json();
    expect(listed).toMatchObject([{ filename: 'foglio.pdf' }]);
  });

  it('saves the roll call at the assembly point with who is missing, linked to the drill', async () => {
    const drill = await created(
      s.teacher.client.post('/class-events', {
        classGroupId: s.classId,
        date: DAY,
        kind: 'evacuation_drill',
        fromSlot: 3,
        toSlot: 3,
      }),
    );
    const body = {
      date: DAY,
      slot: 3,
      calledAt: '10:20',
      presentStudentIds: [s.studentId],
      source: 'register',
    };
    const path = `/classes/${s.classId}/evacuation-roll-calls`;
    expect(error(await s.otherTeacher.client.post(path, body))).toEqual([403, 'not_your_class']);
    expect(error(await s.teacher.client.post(path, { ...body, source: 'paper' }))).toEqual([
      403,
      'role_required',
    ]);
    ids.rollCall = await created(s.teacher.client.post(path, body));
    expect(error(await s.teacher.client.post(path, body))).toEqual([409, 'roll_call_exists']);
    const [saved] = (await s.teacher.client.get(`${path}?from=${DAY}&to=${DAY}`)).json();
    expect(saved).toMatchObject({
      id: ids.rollCall,
      source: 'register',
      classEventId: drill,
      expectedCount: 2,
      presentStudentIds: [s.studentId],
      missingStudentIds: [ids.second],
      extraStudentIds: [],
      cancellation: null,
    });
  });

  it('records the ticked sheet from the office where the school takes paper', async () => {
    const path = `/classes/${s.classId}/evacuation-roll-calls`;
    const body = {
      date: DAY,
      slot: 4,
      calledAt: '11:15',
      presentStudentIds: [s.studentId, ids.second],
      source: 'paper',
    };
    await settings('both', 'register');
    expect(error(await s.secretary.post(path, body))).toEqual([422, 'roll_call_source_not_used']);
    await settings('both', 'both');
    const id = await created(s.secretary.post(path, body));
    expect(
      error(
        await s.secretary.post(path, {
          ...body,
          slot: 5,
          presentStudentIds: ['stu_0000000000000000000a'],
        }),
      ),
    ).toEqual([400, 'not_enrolled']);
    const pdf = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');
    const query = `ownerKind=evacuation_roll_call&ownerId=${id}&filename=appello.pdf`;
    expect((await s.secretary.postBytes(`/attachments?${query}`, pdf)).statusCode).toBe(201);
    expect(
      error(
        await s.otherTeacher.client.post(`/evacuation-roll-calls/${id}/cancel`, {
          reason: 'errore',
        }),
      ),
    ).toEqual([403, 'not_your_roll_call']);
    await created(
      s.secretary.post(`/evacuation-roll-calls/${id}/cancel`, { reason: 'ora sbagliata' }),
    );
  });

  it('sums up the year for the presidenza, also the classes without a drill', async () => {
    expect(error(await s.secretary.get(`/evacuation-summary?schoolYearId=${s.yearId}`))).toEqual([
      403,
      'role_required',
    ]);
    const summary = (
      await principal.client.get(`/evacuation-summary?schoolYearId=${s.yearId}`)
    ).json();
    expect(summary.classes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          classGroupId: s.classId,
          drills: 1,
          other: 0,
          withMissing: 1,
          lastOn: DAY,
        }),
        expect.objectContaining({ classGroupId: s.otherClassId, drills: 0, lastOn: null }),
      ]),
    );
  });

  it('shows the roll calls only of the days a teacher kept the class register', async () => {
    // The other teacher takes the class only from a later day.
    await h.owner.db.insert(teachings).values({
      id: newId('teaching'),
      schoolId: s.schoolId,
      schoolYearId: s.yearId,
      teacherId: s.otherTeacher.userId,
      classGroupId: s.classId,
      subjectId: s.subjectId,
      startsOn: '2026-10-26',
    });
    const path = `/classes/${s.classId}/evacuation-roll-calls`;
    expect(error(await s.otherTeacher.client.get(`${path}?from=${DAY}&to=2026-10-27`))).toEqual([
      403,
      'not_your_class',
    ]);
    const later = await s.otherTeacher.client.get(`${path}?from=2026-10-26&to=2026-10-27`);
    expect(later.statusCode).toBe(200);
    expect(later.json()).toEqual([]);
  });
});
