import { auditLog } from '@registro/db';
import { eq } from 'drizzle-orm';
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

// A Wednesday (ISO weekday 3).
const DAY = '2026-10-21';

type Progress = {
  seen: string | null;
  signed: string | null;
  askAcknowledgement: boolean;
  askLessonSignature: boolean;
  signOnSheet: boolean;
};

/**
 * Supplenze between paper and register (SUB-7): the notice, the notice in the register or on
 * paper, the signature of the hour; the school chooses where.
 */
describe.skipIf(!HAS_TEST_DATABASE)('substitutions signed in the register or on paper', () => {
  let h: Harness;
  let s: SchoolFixture;
  let vice: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const mine = async () =>
    (await s.otherTeacher.client.get(`/me/substitutions?from=${DAY}&to=${DAY}`)).json() as {
      id: string;
      slot: number;
      paperSignature: { recordedBy: string } | null;
      lessonSignedAt: string | null;
      progress: Progress;
    }[];
  const progressOf = async (slot: number) => (await mine()).find((x) => x.slot === slot);
  const board = async () => (await vice.client.get(`/cover/dashboard?date=${DAY}`)).json();
  const settings = (acknowledgement: string, lessonSignature: string) =>
    created(
      vice.client.post('/school/substitution-signature-settings', {
        acknowledgement,
        lessonSignature,
      }),
    );

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    vice = await addMember(s, 'vice_principal', 'Vicepreside');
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
    ids.substitution = await created(
      vice.client.post('/substitutions', {
        teachingId: ids.post,
        date: DAY,
        slot: 2,
        substituteId: s.otherTeacher.userId,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts with both: the register asks, the sheet keeps the box', async () => {
    expect(await progressOf(2)).toMatchObject({
      id: ids.substitution,
      paperSignature: null,
      lessonSignedAt: null,
      progress: {
        seen: null,
        signed: null,
        askAcknowledgement: true,
        askLessonSignature: true,
        signOnSheet: true,
      },
    });
    const b = await board();
    expect(b.sheetSignatures).toBe(true);
    expect(b.covered).toMatchObject([
      { substitutionId: ids.substitution, progress: { seen: null, signOnSheet: true } },
    ]);
  });

  it('takes the notice in the register with a tap', async () => {
    await created(s.otherTeacher.client.post(`/substitutions/${ids.substitution}/seen`));
    expect((await progressOf(2))?.progress).toMatchObject({
      seen: 'register',
      askAcknowledgement: false,
      // The hour is not signed yet: the paper still wants it.
      signOnSheet: true,
    });
  });

  it('lets the office mark «firmato sul foglio» once, recorded, and cancelled with a reason', async () => {
    const path = `/substitutions/${ids.substitution}/paper-signature`;
    expect(error(await s.teacher.client.post(path))).toEqual([403, 'role_required']);
    const mark = await created(s.secretary.post(path));
    expect(error(await vice.client.post(path))).toEqual([422, 'already_marked']);
    expect(await progressOf(2)).toMatchObject({
      paperSignature: { recordedBy: expect.any(String) },
      progress: { signed: 'paper', askLessonSignature: false, signOnSheet: false },
    });
    // A substitution signed on paper is kept, as one signed in the register.
    expect(
      error(
        await vice.client.post(`/substitutions/${ids.substitution}/cancel`, {
          reason: 'docente rientrato',
        }),
      ),
    ).toEqual([422, 'substitution_signed']);
    expect(
      error(await s.teacher.client.post(`${path}/cancel`, { reason: 'segnata per sbaglio' })),
    ).toEqual([403, 'role_required']);
    await created(s.secretary.post(`${path}/cancel`, { reason: 'segnata per sbaglio' }));
    expect(
      error(await s.secretary.post(`${path}/cancel`, { reason: 'segnata per sbaglio' })),
    ).toEqual([404, 'paper_signature_not_found']);
    expect(await progressOf(2)).toMatchObject({
      paperSignature: null,
      progress: { signed: null, askLessonSignature: true, signOnSheet: true },
    });
    const actions = await h.owner.db
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(eq(auditLog.targetId, ids.substitution as string));
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining(['substitution.paper_sign', 'substitution.paper_sign_cancel']),
    );
    expect(mark).toMatch(/^sbp_/);
  });

  it('counts the signature of the hour in the register: the sheet no longer wants it', async () => {
    await created(
      s.otherTeacher.client.post('/lessons', {
        classGroupId: s.classId,
        subjectId: s.subjectId,
        date: DAY,
        slot: 2,
        topic: 'Il Barocco',
      }),
    );
    expect(await progressOf(2)).toMatchObject({
      lessonSignedAt: expect.any(String),
      progress: { seen: 'register', signed: 'register', signOnSheet: false },
    });
    expect((await board()).covered[0].progress.signOnSheet).toBe(false);
  });

  it('with the register only, the sheet has no box and paper marks are refused', async () => {
    expect(
      error(
        await s.teacher.client.post('/school/substitution-signature-settings', {
          acknowledgement: 'register',
          lessonSignature: 'register',
        }),
      ),
    ).toEqual([403, 'role_required']);
    await settings('register', 'register');
    expect((await board()).sheetSignatures).toBe(false);
    expect(
      error(await s.secretary.post(`/substitutions/${ids.substitution}/paper-signature`)),
    ).toEqual([422, 'paper_not_used']);
  });

  it('with paper only, the register does not ask the notice nor the signature', async () => {
    await settings('paper', 'paper');
    ids.second = await created(
      vice.client.post('/substitutions', {
        teachingId: ids.post,
        date: DAY,
        slot: 4,
        substituteId: s.otherTeacher.userId,
      }),
    );
    expect((await progressOf(4))?.progress).toEqual({
      seen: null,
      signed: null,
      askAcknowledgement: false,
      askLessonSignature: false,
      signOnSheet: true,
    });
    await created(s.secretary.post(`/substitutions/${ids.second}/paper-signature`));
    expect((await progressOf(4))?.progress).toMatchObject({
      seen: 'paper',
      signed: 'paper',
      signOnSheet: false,
    });
    await settings('both', 'both');
  });

  it('keeps the scanned sheet of the day for the office', async () => {
    expect((await s.secretary.get(`/substitution-sheets?date=${DAY}`)).json()).toEqual({
      id: null,
      date: DAY,
      sheetSignatures: true,
    });
    expect(error(await s.teacher.client.post('/substitution-sheets', { date: DAY }))).toEqual([
      403,
      'role_required',
    ]);
    const sheet = await created(s.secretary.post('/substitution-sheets', { date: DAY }));
    expect(await created(vice.client.post('/substitution-sheets', { date: DAY }))).toBe(sheet);
    const pdf = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');
    const query = `ownerKind=substitution_sheet&ownerId=${sheet}&filename=foglio.pdf`;
    expect(error(await s.teacher.client.postBytes(`/attachments?${query}`, pdf))).toEqual([
      403,
      'attachment_access_denied',
    ]);
    expect((await s.secretary.postBytes(`/attachments?${query}`, pdf)).statusCode).toBe(201);
    const listed = (
      await vice.client.get(`/attachments?ownerKind=substitution_sheet&ownerId=${sheet}`)
    ).json();
    expect(listed).toMatchObject([{ filename: 'foglio.pdf' }]);
  });
});
