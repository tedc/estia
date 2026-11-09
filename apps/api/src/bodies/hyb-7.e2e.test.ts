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

// Today, in a while: the attendance is taken with a tap on the day of the meeting. Run far from
// midnight (Italian time), or the meeting falls on tomorrow.
const soon = () => new Date(Date.now() + 20 * 60_000).toISOString();
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Collegial bodies and scrutini between paper and register (HYB-7): the attendance with a tap or
 * from the signed sheet, the minutes signed by chair and secretary in the register or recorded
 * «firmato su carta», the tabellone signed by the council.
 */
describe.skipIf(!HAS_TEST_DATABASE)('collegial acts between paper and register (HYB-7)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let coordinator: { userId: string; client: Client };
  let principal: { userId: string; client: Client };
  let stranger: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const settings = (body: Record<string, unknown>) =>
    principal.client.post('/school/collegial-signature-settings', {
      attendance: 'both',
      minutes: 'both',
      board: 'both',
      boardTeachersSign: true,
      ...body,
    });
  const convene = async (scheduledAt: string) =>
    created(
      coordinator.client.post(`/bodies/${ids.council}/meetings`, {
        scheduledAt,
        place: 'Aula 12',
        agenda: ['Andamento didattico'],
        urgentReason: 'Situazione da discutere subito',
        notify: false,
      }),
    );

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    coordinator = await addMember(s, 'teacher', 'Prof.ssa Gialli');
    principal = await addMember(s, 'principal', 'Dirigente');
    stranger = await addMember(s, 'teacher', 'Prof. Esterno');
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: coordinator.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    await created(
      s.secretary.post(`/classes/${s.classId}/coordinator`, { teacherId: coordinator.userId }),
    );
    ids.council = await created(
      s.secretary.post('/bodies', {
        schoolYearId: s.yearId,
        kind: 'class_council',
        name: 'Consiglio della classe 4ª B',
        classGroupId: s.classId,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts with both forms everywhere, and the presidenza changes them', async () => {
    const read = await s.teacher.client.get('/school/collegial-signature-settings');
    expect(read.json()).toEqual({
      attendance: 'both',
      minutes: 'both',
      board: 'both',
      boardTeachersSign: true,
    });
    expect(error(await s.teacher.client.post('/school/collegial-signature-settings', {}))).toEqual([
      400,
      'validation_failed',
    ]);
  });

  it('takes the attendance with a tap and from the signed sheet', async () => {
    ids.meeting = await convene(soon());
    const sheet = (
      await s.teacher.client.get(`/body-meetings/${ids.meeting}/attendance-sheet`)
    ).json();
    expect(sheet.channel).toBe('both');
    expect(sheet.selfMark).toEqual({ ok: true, reason: null });
    await created(s.teacher.client.post(`/body-meetings/${ids.meeting}/attendance/self`, {}));
    expect(
      error(await s.teacher.client.post(`/body-meetings/${ids.meeting}/attendance/self`, {})),
    ).toEqual([422, 'already_recorded']);
    expect(
      error(await stranger.client.post(`/body-meetings/${ids.meeting}/attendance/self`, {})),
    ).toEqual([403, 'not_convened']);
    const after = (
      await s.teacher.client.get(`/body-meetings/${ids.meeting}/attendance-sheet`)
    ).json();
    const mine = after.rows.find((r: { userId: string }) => r.userId === s.teacher.userId);
    expect(mine).toMatchObject({ present: true, source: 'self' });

    // The secretary records from the signed sheet: who, when, how, in audit_log.
    const entries = after.rows.map((r: { attendanceId: string }) => ({
      attendanceId: r.attendanceId,
      present: true,
    }));
    await created(
      coordinator.client.post(`/body-meetings/${ids.meeting}/attendance`, {
        entries,
        fromSheet: true,
      }),
    );
    const recorded = (
      await coordinator.client.get(`/body-meetings/${ids.meeting}/attendance-sheet`)
    ).json();
    expect(recorded.rows.every((r: { source: string }) => r.source === 'sheet')).toBe(true);

    // Only the register: no sheet, and the reverse.
    await created(settings({ attendance: 'register' }));
    expect(
      error(
        await coordinator.client.post(`/body-meetings/${ids.meeting}/attendance`, {
          entries,
          fromSheet: true,
        }),
      ),
    ).toEqual([422, 'paper_not_used']);
    await created(settings({ attendance: 'paper' }));
    expect(
      error(await coordinator.client.post(`/body-meetings/${ids.meeting}/attendance`, { entries })),
    ).toEqual([422, 'register_not_used']);
    await created(settings({}));
  });

  it('the minutes are signed in the register by chair and secretary, and close', async () => {
    await created(coordinator.client.post(`/body-meetings/${ids.meeting}/minutes`, {}));
    const path = `/body-meetings/${ids.meeting}/minutes/1`;
    expect(error(await s.teacher.client.post(`${path}/signatures`, { role: 'chair' }))).toEqual([
      403,
      'chair_signer_required',
    ]);
    // The office records «firmato su carta»; it never signs in the chair's name.
    expect(error(await s.secretary.post(`${path}/signatures`, { role: 'chair' }))).toEqual([
      403,
      'chair_signer_required',
    ]);
    await created(coordinator.client.post(`${path}/signatures`, { role: 'chair' }));
    // The first signature closes the minutes, as an approval does.
    expect(
      error(await coordinator.client.post(`/body-meetings/${ids.meeting}/minutes`, {})),
    ).toEqual([422, 'minutes_approved']);
    expect(
      error(await coordinator.client.post(`${path}/signatures`, { role: 'secretary' })),
    ).toEqual([422, 'already_signed']);
    expect(error(await stranger.client.post(`${path}/signatures`, { role: 'secretary' }))).toEqual([
      403,
      'secretary_required',
    ]);
    await created(s.teacher.client.post(`${path}/signatures`, { role: 'secretary' }));
    const view = (await s.teacher.client.get(`${path}/signatures`)).json();
    expect(view.progress).toMatchObject({ where: 'register', signed: 2, of: 2 });
    expect(view.slots.map((x: { signature: { userId: string } }) => x.signature.userId)).toEqual([
      coordinator.userId,
      s.teacher.userId,
    ]);
    // Once signed, the self-marking is closed too.
    const sheet = (
      await s.teacher.client.get(`/body-meetings/${ids.meeting}/attendance-sheet`)
    ).json();
    expect(sheet.selfMark.ok).toBe(false);
  });

  it('the minutes «firmato su carta»: recorded with the date, cancelled with a reason', async () => {
    const meeting = await convene(inDays(10));
    await created(coordinator.client.post(`/body-meetings/${meeting}/minutes`, {}));
    const path = `/body-meetings/${meeting}/minutes/1`;
    await created(settings({ minutes: 'paper' }));
    expect(error(await coordinator.client.post(`${path}/signatures`, { role: 'chair' }))).toEqual([
      422,
      'register_not_used',
    ]);
    // The office records the signed sheet; that closes the minutes.
    const record = await created(
      s.secretary.post(`${path}/paper-signature`, { signedOn: today() }),
    );
    expect(error(await s.secretary.post(`${path}/paper-signature`, { signedOn: today() }))).toEqual(
      [422, 'already_marked'],
    );
    expect(
      error(await s.teacher.client.post(`${path}/paper-signature`, { signedOn: today() })),
    ).toEqual([403, 'body_role_required']);
    let view = (await s.secretary.get(`${path}/signatures`)).json();
    expect(view.progress).toMatchObject({ where: 'paper' });
    expect(view.paper).toMatchObject({ id: record, signedOn: today() });
    // The scanned sheet goes on the paper record.
    const scan = await s.secretary.postBytes(
      `/attachments?ownerKind=meeting_minutes_paper&ownerId=${record}&filename=verbale.pdf`,
      Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n'),
    );
    expect(scan.statusCode).toBe(201);
    await created(
      s.secretary.post(`${path}/paper-signature/cancel`, { reason: 'Foglio sbagliato' }),
    );
    view = (await s.secretary.get(`${path}/signatures`)).json();
    expect(view.paper).toBeNull();
    expect(
      error(await s.secretary.post(`${path}/paper-signature/cancel`, { reason: 'Ancora' })),
    ).toEqual([404, 'paper_signature_not_found']);
    // The minutes stay closed: an act is never reopened.
    expect(error(await coordinator.client.post(`/body-meetings/${meeting}/minutes`, {}))).toEqual([
      422,
      'minutes_approved',
    ]);
    await created(settings({}));
  });

  it('the tabellone and the minutes of a closed scrutinio are signed by the council', async () => {
    const period = await created(
      s.secretary.post(`/school-years/${s.yearId}/periods`, {
        kind: 'other',
        ordinal: 1,
        name: 'Anno',
        startsOn: '2026-09-14',
        endsOn: '2027-06-10',
      }),
    );
    ids.scrutiny = await created(
      coordinator.client.post('/scrutinies', { periodId: period, classGroupId: s.classId }),
    );
    const board = `/scrutinies/${ids.scrutiny}/board`;
    expect(error(await coordinator.client.post(`${board}/signatures`, { role: 'chair' }))).toEqual([
      422,
      'scrutiny_open',
    ]);
    for (const [client, subjectId] of [
      [s.teacher.client, s.subjectId],
      [coordinator.client, s.otherSubjectId],
    ] as const)
      await created(
        client.post(`/scrutinies/${ids.scrutiny}/grades`, {
          studentId: s.studentId,
          subjectId,
          grade: 7,
        }),
      );
    await created(
      coordinator.client.post(`/scrutinies/${ids.scrutiny}/behaviour`, {
        studentId: s.studentId,
        grade: 8,
      }),
    );
    await created(
      coordinator.client.post(`/scrutinies/${ids.scrutiny}/outcomes`, {
        studentId: s.studentId,
        outcome: 'admitted',
      }),
    );
    await created(coordinator.client.post(`/scrutinies/${ids.scrutiny}/close`, {}));

    expect(error(await s.secretary.post(`${board}/signatures`, { role: 'chair' }))).toEqual([
      403,
      'chair_signer_required',
    ]);
    await created(coordinator.client.post(`${board}/signatures`, { role: 'chair' }));
    expect(error(await stranger.client.post(`${board}/signatures`, { role: 'teacher' }))).toEqual([
      403,
      'council_member_required',
    ]);
    // Where the school has only chair and secretary sign, a teacher's signature is refused.
    await created(settings({ boardTeachersSign: false }));
    expect(error(await s.teacher.client.post(`${board}/signatures`, { role: 'teacher' }))).toEqual([
      422,
      'teachers_do_not_sign',
    ]);
    await created(settings({}));
    let view = (await s.teacher.client.get(`${board}/signatures`)).json();
    // Chair, secretary, and the two teachers of the class (the chair is one of them).
    expect(view.progress).toMatchObject({ where: null, signed: 2, of: 4, signOnPaper: true });
    await created(s.teacher.client.post(`${board}/signatures`, { role: 'secretary' }));
    view = (await s.teacher.client.get(`${board}/signatures`)).json();
    expect(view.progress).toMatchObject({ where: 'register', signed: 4, of: 4 });
    // On paper too, the register signatures stay what counts.
    const paper = await created(
      s.secretary.post(`${board}/paper-signature`, { signedOn: today() }),
    );
    view = (await s.teacher.client.get(`${board}/signatures`)).json();
    expect(view.progress.where).toBe('register');
    expect(view.paper.id).toBe(paper);

    // The minutes of the scrutinio: chair and secretary.
    await created(coordinator.client.post(`/scrutinies/${ids.scrutiny}/minutes`, {}));
    const minutes = `/scrutinies/${ids.scrutiny}/minutes/1`;
    await created(s.teacher.client.post(`${minutes}/signatures`, { role: 'secretary' }));
    expect(error(await coordinator.client.post(`/scrutinies/${ids.scrutiny}/minutes`, {}))).toEqual(
      [422, 'minutes_approved'],
    );
    await created(coordinator.client.post(`${minutes}/signatures`, { role: 'chair' }));
    expect((await s.teacher.client.get(`${minutes}/signatures`)).json().progress).toMatchObject({
      where: 'register',
    });
  });
});
