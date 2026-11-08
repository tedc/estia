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
 * What SUB-6 left open (SUB-8): the families told when a late entry or an early exit is taken
 * back, the same notice from the class annotations, how who anticipates signs the hour. The school
 * of SUB-6: 4ª B, Rossi (absent)
 * in the 1st and 3rd hour, Seconda in the 2nd, Ultima in the 4th and last, a support teacher with
 * Rossi in the 1st. 5ª A: Bianchi (absent) in the 1st and 4th.
 */
describe.skipIf(!HAS_TEST_DATABASE)('cover: what SUB-6 left open', () => {
  let h: Harness;
  let s: SchoolFixture;
  let vice: { userId: string; client: Client };
  let ultima: { userId: string; client: Client };
  let support: { userId: string; client: Client };
  let rossiPost: string;
  let secondaPost: string;
  let bianchiPost: string;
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
    secondaPost = await post(seconda.userId, s.classId, s.otherSubjectId);
    await hour(secondaPost, 2);
    ultima = await addMember(s, 'teacher', 'Prof. Ultima');
    await hour(await post(ultima.userId, s.classId, s.otherSubjectId), 4);
    support = await addMember(s, 'teacher', 'Prof. Sostegno');
    await hour(await post(support.userId, s.classId, s.subjectId, 'support'), 1);
    bianchiPost = await post(s.otherTeacher.userId, s.otherClassId, s.subjectId);
    await hour(bianchiPost, 1);
    await hour(bianchiPost, 4);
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

  type Notice = { title: string; body: string; cancellation: unknown };
  const notices = async (): Promise<Notice[]> =>
    (await s.parent.client.get('/me/communications')).json();
  const options = async () => (await vice.client.get('/school/cover-options-settings')).json();

  it('tells the families when the late entry of the day is taken back', async () => {
    const id = await created(
      vice.client.post('/cover/resolve', {
        teachingId: rossiPost,
        date: DAY,
        slot: 1,
        kind: 'late_entry',
      }),
    );
    expect(
      (await vice.client.post(`/class-events/${id}/cancel`, { reason: 'Rientra il docente' }))
        .statusCode,
    ).toBe(201);
    const all = await notices();
    const taken = all.find((n) => n.title.startsWith('Annullata l’entrata'));
    expect(taken).toMatchObject({
      title: 'Annullata l’entrata posticipata della 4ª B il 05/11/2026',
      cancellation: null,
    });
    expect(taken?.body).toContain('entra secondo l’orario');
    expect(taken?.body).not.toContain('Rossi');
    expect(all.find((n) => n.title.startsWith('Entrata'))?.cancellation).not.toBeNull();
    // The hour is to cover again.
    expect(await open('4ª B', 1)).toMatchObject({ lateEntry: true });
  });

  it('sends the same notice for a late entry written in the class annotations', async () => {
    const id = await created(
      vice.client.post('/class-events', {
        classGroupId: s.classId,
        date: DAY,
        kind: 'late_entry',
        fromSlot: 1,
        toSlot: 2,
      }),
    );
    const standing = (await notices()).filter(
      (n) => n.title.startsWith('Entrata') && !n.cancellation,
    );
    expect(standing.map((n) => n.body)).toEqual([expect.stringContaining('entra alla 3ª ora')]);
    // The notice that the earlier late entry was taken back is withdrawn: one notice stands.
    expect(
      (await notices()).filter((n) => n.title.startsWith('Annullata l’entrata') && !n.cancellation),
    ).toHaveLength(0);
    expect(
      (await vice.client.post(`/class-events/${id}/cancel`, { reason: 'Errore di inserimento' }))
        .statusCode,
    ).toBe(201);
    expect((await notices()).filter((n) => n.title.startsWith('Annullata l’entrata'))).toHaveLength(
      2,
    );
    expect(
      (await notices()).filter((n) => n.title.startsWith('Annullata l’entrata') && !n.cancellation),
    ).toHaveLength(1);
  });

  it('tells nobody when the school does not tell the families', async () => {
    const defaults = await options();
    expect(
      (
        await vice.client.post('/school/cover-options-settings', {
          ...defaults,
          notifyFamilies: false,
        })
      ).statusCode,
    ).toBe(201);
    const before = (await notices()).length;
    const id = await created(
      vice.client.post('/class-events', {
        classGroupId: s.classId,
        date: DAY,
        kind: 'early_exit',
        fromSlot: 4,
        toSlot: 4,
      }),
    );
    await vice.client.post(`/class-events/${id}/cancel`, { reason: 'Errore di inserimento' });
    expect((await notices()).length).toBe(before);
    expect((await vice.client.post('/school/cover-options-settings', defaults)).statusCode).toBe(
      201,
    );
  });

  it('who anticipates signs their own subject, or as the substitute if the school prefers it', async () => {
    const defaults = await options();
    expect(defaults.anticipationSignature).toBe('own_subject');
    const substitutionId = await created(
      vice.client.post('/cover/anticipate', {
        teachingId: rossiPost,
        date: DAY,
        slot: 3,
        substituteId: ultima.userId,
      }),
    );
    const toSign = async () =>
      (await ultima.client.get(`/me/today?date=${DAY}`))
        .json()
        .unsignedHours.filter((h: { slot: number }) => h.slot === 3);
    expect(await toSign()).toEqual([
      expect.objectContaining({ classGroupId: s.classId, subjectId: s.otherSubjectId }),
    ]);
    const lesson = (subjectId: string) =>
      ultima.client.post('/lessons', { classGroupId: s.classId, subjectId, date: DAY, slot: 3 });
    expect(error(await lesson(s.subjectId))).toEqual([400, 'anticipation_own_subject']);
    const own = await created(lesson(s.otherSubjectId));
    const signatureOf = async (lessonId: string) =>
      (await vice.client.get(`/classes/${s.classId}/lessons?from=${DAY}&to=${DAY}`))
        .json()
        .find((l: { id: string }) => l.id === lessonId)?.signatures;
    expect(await signatureOf(own)).toEqual([
      expect.objectContaining({
        teacherId: ultima.userId,
        role: 'curricular',
        substitutionId: null,
      }),
    ]);

    // The school prefers the signature as the substitute; a client that leaves it out keeps it.
    expect(
      (
        await vice.client.post('/school/cover-options-settings', {
          ...defaults,
          anticipationSignature: 'substitute',
        })
      ).statusCode,
    ).toBe(201);
    const { anticipationSignature: _left, ...older } = defaults;
    expect((await vice.client.post('/school/cover-options-settings', older)).statusCode).toBe(201);
    expect((await options()).anticipationSignature).toBe('substitute');
    const asSubstitute = await created(lesson(s.subjectId));
    expect(await signatureOf(asSubstitute)).toEqual([
      expect.objectContaining({ teacherId: ultima.userId, role: 'substitute', substitutionId }),
    ]);
    expect((await vice.client.post('/school/cover-options-settings', defaults)).statusCode).toBe(
      201,
    );
  });
});
