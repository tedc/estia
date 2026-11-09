import { auditLog, consentForms } from '@registro/db';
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

const DAY = '2027-05-10';
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const daysBefore = (iso: string, days: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

/**
 * Forms and trips between paper and register (HYB-2): the office records a slip signed on paper
 * (it counts as the answer in the register, also for the trip), cancels it with a reason, the
 * school chooses the forms it uses; the companions take on the duty of supervision in the
 * register or on the signed sheet before the approval.
 */
describe.skipIf(!HAS_TEST_DATABASE)('forms and trips on paper, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let father: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const status = async () =>
    (await s.secretary.get(`/consent-forms/${ids.form}/status`)).json() as {
      students: {
        requestId: string;
        answer: string | null;
        respondentRole: string | null;
        paperAnswer: { signedOn: string; signer: string; guardianNames: string[] } | null;
      }[];
      byClass: { accepted: number }[];
      answerChannel: string;
    };
  const tripDetail = async () => (await s.teacher.client.get(`/field-trips/${ids.trip}`)).json();

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    father = await addMember(s, 'guardian', 'Papà Verdi');
    await created(
      s.secretary.post('/guardianships', {
        studentId: s.studentId,
        userId: father.userId,
        relationship: 'father',
      }),
    );
    ids.trip = await created(
      s.teacher.client.post('/field-trips', {
        schoolYearId: s.yearId,
        kind: 'outing',
        title: 'Visita al Museo Egizio',
        destination: 'Torino, Museo Egizio',
        startsOn: DAY,
        endsOn: DAY,
        classGroupIds: [s.classId],
      }),
    );
    ids.form = await created(
      s.teacher.client.post(`/field-trips/${ids.trip}/authorisation`, {
        body: 'Autorizzo mia figlia a partecipare alla visita al Museo Egizio.',
        deadline: '2099-01-01',
      }),
    );
    ids.request = (await status()).students[0]?.requestId as string;
  });

  afterAll(async () => {
    await h?.close();
  });

  it('records the signed slip as the answer, for the office only', async () => {
    const signers = (
      await s.secretary.get(`/consent-requests/${ids.request}/paper-signers`)
    ).json();
    expect(signers).toMatchObject({ studentIsAdult: false, signaturesToAccept: 1 });
    expect(signers.guardians.map((g: { id: string }) => g.id).sort()).toEqual(
      [s.parent.userId, father.userId].sort(),
    );
    const slip = {
      answer: 'accepted',
      signedOn: today(),
      signer: 'guardian',
      guardianIds: [s.parent.userId],
    };
    const path = `/consent-requests/${ids.request}/paper-answer`;
    expect(error(await s.teacher.client.post(path, slip))).toEqual([403, 'role_required']);
    expect(
      error(await s.secretary.post(path, { ...slip, guardianIds: [s.otherTeacher.userId] })),
    ).toEqual([422, 'signer_not_respondent']);
    expect(error(await s.secretary.post(path, { ...slip, signedOn: '2099-01-02' }))).toEqual([
      422,
      'signed_in_future',
    ]);
    ids.slip = await created(s.secretary.post(path, slip));
    expect(error(await s.secretary.post(path, slip))).toEqual([422, 'already_marked']);
    expect(
      error(
        await s.parent.client.post(`/consent-requests/${ids.request}/answer`, {
          answer: 'refused',
        }),
      ),
    ).toEqual([422, 'already_answered']);
    const [row] = (await status()).students;
    expect(row).toMatchObject({
      answer: 'accepted',
      respondentRole: 'paper',
      paperAnswer: { signedOn: today(), signer: 'guardian', guardianNames: ['Mamma Verdi'] },
    });
    // The family sees the answer given on paper.
    const [mine] = (await s.parent.client.get('/me/consent-requests')).json();
    expect(mine).toMatchObject({
      answer: 'accepted',
      respondentRole: 'paper',
      answerOnPaper: false,
    });
  });

  it('counts the paper answer for the authorised participants of the trip', async () => {
    const detail = await tripDetail();
    expect(detail.participants).toMatchObject([
      { studentId: s.studentId, authorisation: 'accepted', classGroupId: s.classId },
    ]);
  });

  it('attaches the scanned slip, for the office only', async () => {
    const pdf = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');
    const query = `ownerKind=consent_paper_answer&ownerId=${ids.slip}&filename=tagliando.pdf`;
    expect(error(await s.teacher.client.postBytes(`/attachments?${query}`, pdf))).toEqual([
      403,
      'attachment_access_denied',
    ]);
    expect((await s.secretary.postBytes(`/attachments?${query}`, pdf)).statusCode).toBe(201);
  });

  it('cancels a wrong slip with a reason, with its answer, and records it again', async () => {
    const cancel = `/consent-requests/${ids.request}/paper-answer/cancel`;
    expect(error(await s.secretary.post(cancel, {}))).toEqual([400, 'validation_failed']);
    await created(s.secretary.post(cancel, { reason: 'Tagliando di un altro studente' }));
    expect((await status()).students[0]).toMatchObject({ answer: null, paperAnswer: null });
    expect((await tripDetail()).participants[0].authorisation).toBeNull();
    expect(error(await s.secretary.post(cancel, { reason: 'di nuovo' }))).toEqual([
      404,
      'paper_answer_not_found',
    ]);
    await created(
      s.secretary.post(`/consent-requests/${ids.request}/paper-answer`, {
        answer: 'accepted',
        signedOn: today(),
        signer: 'guardian',
        guardianIds: [father.userId],
      }),
    );
    expect((await tripDetail()).participants[0].authorisation).toBe('accepted');
    // Who recorded and cancelled it, and when, is in the audit log.
    const audit = await h.owner.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.targetId, ids.slip as string));
    expect(audit.map((a) => a.action).sort()).toEqual([
      'consent.paper_answer',
      'consent.paper_answer_cancel',
    ]);
    expect(audit.every((a) => a.actorId !== null)).toBe(true);
  });

  it('follows the forms the school uses: register only, paper only', async () => {
    await created(
      principal.client.post('/school/consent-channel-settings', { answer: 'register' }),
    );
    const other = await created(
      s.teacher.client.post('/consent-forms', {
        kind: 'photo_release',
        title: 'Liberatoria foto',
        body: 'Autorizzo le foto di classe.',
        audience: { classGroupIds: [s.classId] },
        notify: false,
      }),
    );
    const request = (await s.secretary.get(`/consent-forms/${other}/status`)).json().students[0]
      .requestId;
    const slip = {
      answer: 'accepted',
      signedOn: today(),
      signer: 'guardian',
      guardianIds: [s.parent.userId],
    };
    expect(
      error(await s.secretary.post(`/consent-requests/${request}/paper-answer`, slip)),
    ).toEqual([422, 'paper_not_used']);
    await created(principal.client.post('/school/consent-channel-settings', { answer: 'paper' }));
    expect(
      error(
        await s.parent.client.post(`/consent-requests/${request}/answer`, { answer: 'accepted' }),
      ),
    ).toEqual([422, 'register_not_used']);
    const mine = (await s.parent.client.get('/me/consent-requests'))
      .json()
      .find((r: { requestId: string }) => r.requestId === request);
    expect(mine).toMatchObject({ canAnswer: false, answerOnPaper: true });
    await created(s.secretary.post(`/consent-requests/${request}/paper-answer`, slip));
    await created(principal.client.post('/school/consent-channel-settings', { answer: 'both' }));
  });

  it('asks both parents on the slip of a form for both', async () => {
    const both = await created(
      s.teacher.client.post('/consent-forms', {
        kind: 'participation',
        title: 'Soggiorno all’estero',
        body: 'Autorizziamo la partecipazione al soggiorno.',
        audience: { classGroupIds: [s.classId] },
        notify: false,
        allGuardians: true,
      }),
    );
    const request = (await s.secretary.get(`/consent-forms/${both}/status`)).json().students[0]
      .requestId;
    expect(
      (await s.secretary.get(`/consent-requests/${request}/paper-signers`)).json(),
    ).toMatchObject({ signaturesToAccept: 2 });
    const path = `/consent-requests/${request}/paper-answer`;
    const slip = { answer: 'accepted', signedOn: today(), signer: 'guardian' };
    expect(
      error(await s.secretary.post(path, { ...slip, guardianIds: [s.parent.userId] })),
    ).toEqual([422, 'second_signature_required']);
    await created(
      s.secretary.post(path, { ...slip, guardianIds: [s.parent.userId, father.userId] }),
    );
  });

  it('approves only once the companions needed took on the duty of supervision', async () => {
    const companion = await created(
      s.teacher.client.post(`/field-trips/${ids.trip}/companions`, {
        teacherId: s.teacher.userId,
      }),
    );
    expect(error(await principal.client.post(`/field-trips/${ids.trip}/approve`, {}))).toEqual([
      422,
      'companion_commitment_missing',
    ]);
    expect(
      error(await s.otherTeacher.client.post(`/trip-companions/${companion}/commitment`, {})),
    ).toEqual([403, 'not_your_commitment']);
    const paper = `/trip-companions/${companion}/paper-commitment`;
    expect(error(await s.teacher.client.post(paper, { signedOn: today() }))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await s.secretary.post(paper, { signedOn: '2099-01-02' }))).toEqual([
      422,
      'signed_in_future',
    ]);
    await created(s.secretary.post(paper, { signedOn: today() }));
    expect(
      error(await s.teacher.client.post(`/trip-companions/${companion}/commitment`, {})),
    ).toEqual([422, 'already_committed']);
    expect((await tripDetail()).companions[0]).toMatchObject({
      commitment: { where: 'paper' },
      paperCommitment: { signedOn: today() },
    });
    // Cancelled, the teacher commits in the register instead.
    await created(s.secretary.post(`${paper}/cancel`, { reason: 'Foglio di un’altra uscita' }));
    await created(s.teacher.client.post(`/trip-companions/${companion}/commitment`, {}));
    const detail = await tripDetail();
    expect(detail).toMatchObject({
      committedCompanions: 1,
      commitment: { channel: 'both', beforeApproval: true },
    });
    expect(detail.companions[0].commitment.where).toBe('register');
    await created(principal.client.post(`/field-trips/${ids.trip}/approve`, {}));
    expect(
      error(
        await s.teacher.client.post(`/trip-companions/${companion}/commitment/withdraw`, {
          reason: 'Non posso più',
        }),
      ),
    ).toEqual([422, 'trip_approved']);
  });

  it('lets the presidenza choose where the companions commit', async () => {
    const defaults = (await s.teacher.client.get('/school/trip-settings')).json();
    expect(defaults).toEqual({
      classAwayPercent: 100,
      companionCommitment: 'both',
      approvalNeedsCommitment: true,
    });
    await created(
      principal.client.post('/school/trip-settings', {
        classAwayPercent: 100,
        companionCommitment: 'paper',
        approvalNeedsCommitment: false,
      }),
    );
    // An older client leaving the choices out does not reset them.
    await created(principal.client.post('/school/trip-settings', { classAwayPercent: 100 }));
    expect((await s.teacher.client.get('/school/trip-settings')).json()).toMatchObject({
      companionCommitment: 'paper',
      approvalNeedsCommitment: false,
    });
  });

  it('judges who may sign by the date written on the sheet, not by today', async () => {
    // Luca turns 18 today: on yesterday's sheet a guardian signed for him.
    const now = today();
    const luca = await created(
      s.secretary.post('/students', {
        givenName: 'Luca',
        familyName: 'Verdi',
        birthDate: `${Number(now.slice(0, 4)) - 18}${now.slice(4)}`,
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: luca,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
    await created(
      s.secretary.post('/guardianships', {
        studentId: luca,
        userId: father.userId,
        relationship: 'father',
      }),
    );
    const form = await created(
      s.teacher.client.post('/consent-forms', {
        kind: 'photo_release',
        title: 'Liberatoria video',
        body: 'Autorizzo le riprese della recita.',
        audience: { studentIds: [luca] },
        notify: false,
      }),
    );
    // The form went out a few days ago.
    await h.owner.db
      .update(consentForms)
      .set({ createdAt: new Date(Date.now() - 3 * 86_400_000) })
      .where(eq(consentForms.id, form));
    const request = (await s.secretary.get(`/consent-forms/${form}/status`)).json().students[0]
      .requestId;
    const signers = `/consent-requests/${request}/paper-signers`;
    expect((await s.secretary.get(signers)).json()).toMatchObject({
      studentIsAdult: true,
      guardians: [],
    });
    const yesterday = daysBefore(now, 1);
    const onSheet = (await s.secretary.get(`${signers}?on=${yesterday}`)).json();
    expect(onSheet).toMatchObject({ studentIsAdult: false });
    expect(onSheet.guardians.map((g: { id: string }) => g.id)).toEqual([father.userId]);
    expect(error(await s.secretary.get(`${signers}?on=ieri`))).toEqual([400, 'validation_failed']);
    await created(
      s.secretary.post(`/consent-requests/${request}/paper-answer`, {
        answer: 'accepted',
        signedOn: yesterday,
        signer: 'guardian',
        guardianIds: [father.userId],
      }),
    );
  });
});
