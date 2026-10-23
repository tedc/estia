import { auditLog } from '@registro/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

type Member = Awaited<ReturnType<typeof addMember>>;

/** GLO, approval, family signature, PFI with its tutor, legal deadlines. */
describe.skipIf(!HAS_TEST_DATABASE)('plan cycle, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Member;
  let referent: Member;
  let vocTeacher: Member;
  const ids: Record<string, string> = {};
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
  const pei = (text: string) => ({
    kind: 'pei',
    schoolYearId: s.yearId,
    sections: { quadro_informativo: { text } },
    measures: [{ kind: 'compensatory', text: `Mappe (${text})` }],
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    referent = await addMember(s, 'inclusion_referent', 'Referente inclusione');
    vocTeacher = await addMember(s, 'teacher', 'Prof. Gialli');
    // A first class of a vocational course, with its teacher and a student.
    ids.course = await created(
      s.secretary.post('/courses', { name: 'Servizi commerciali', vocational: true }),
    );
    ids.vocClass = await created(
      s.secretary.post('/classes', {
        schoolYearId: s.yearId,
        level: 1,
        section: 'P',
        courseId: ids.course,
      }),
    );
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: vocTeacher.userId,
        classGroupId: ids.vocClass,
        subjectId: s.subjectId,
      }),
    );
    ids.vocStudent = await created(
      s.secretary.post('/students', {
        givenName: 'Luca',
        familyName: 'Blu',
        birthDate: '2012-05-02',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.vocStudent,
        classGroupId: ids.vocClass,
        startsOn: '2026-09-15',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('names a GLO for one student, hidden from the list of the other staff', async () => {
    expect(
      error(
        await s.secretary.post('/bodies', { schoolYearId: s.yearId, kind: 'glo', name: 'GLO' }),
      ),
    ).toEqual([400, 'glo_student']);
    const glo = {
      schoolYearId: s.yearId,
      kind: 'glo',
      name: 'GLO di Giulia',
      studentId: s.studentId,
    };
    ids.glo = await created(s.secretary.post('/bodies', glo));
    expect(error(await s.secretary.post('/bodies', glo))).toEqual([422, 'glo_exists']);
    const members = (await s.secretary.get(`/bodies/${ids.glo}/members`)).json();
    expect(members.map((m: { userId: string }) => m.userId)).toEqual(
      expect.arrayContaining([s.teacher.userId, s.parent.userId]),
    );
    const seenByTeacher = (await s.teacher.client.get('/bodies')).json();
    expect(seenByTeacher.some((b: { id: string }) => b.id === ids.glo)).toBe(false);
    const seenBySecretary = (await s.secretary.get('/bodies')).json();
    expect(seenBySecretary.find((b: { id: string }) => b.id === ids.glo)?.studentId).toBe(
      s.studentId,
    );
  });

  it('audits every read of a GLO meeting', async () => {
    ids.gloMeeting = await created(
      s.secretary.post(`/bodies/${ids.glo}/meetings`, {
        scheduledAt: inDays(10),
        place: 'Aula 3',
        agenda: ['Redazione del PEI'],
        notify: false,
      }),
    );
    expect((await s.teacher.client.get(`/body-meetings/${ids.gloMeeting}`)).statusCode).toBe(200);
    const reads = await h.owner.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'body.glo_meeting_read'));
    expect(reads.map((r) => r.targetId)).toContain(ids.gloMeeting);
  });

  it('closes the GLO to a guardian the court excludes after the convocation', async () => {
    const father = await addMember(s, 'guardian', 'Papà Verdi');
    const guardianship = await created(
      s.secretary.post('/guardianships', {
        studentId: s.studentId,
        userId: father.userId,
        relationship: 'father',
      }),
    );
    const meeting = await created(
      s.secretary.post(`/bodies/${ids.glo}/meetings`, {
        scheduledAt: inDays(12),
        place: 'Aula 3',
        agenda: ['Verifica intermedia del PEI'],
        notify: false,
      }),
    );
    expect((await father.client.get(`/body-meetings/${meeting}`)).statusCode).toBe(200);
    await created(
      s.secretary.post(`/guardianships/${guardianship}/deny-access`, {
        reason: 'Provvedimento del tribunale',
      }),
    );
    expect(error(await father.client.get(`/body-meetings/${meeting}`))).toEqual([
      404,
      'body_meeting_not_found',
    ]);
    expect((await father.client.get(`/bodies/${ids.glo}/meetings`)).json()).toEqual([]);
    const members = (await s.secretary.get(`/bodies/${ids.glo}/members`)).json();
    expect(members.map((m: { userId: string }) => m.userId)).not.toContain(father.userId);
  });

  it('approves a PEI through the GLO, once, and puts the approved version in force', async () => {
    ids.v1 = await created(s.teacher.client.post(`/students/${s.studentId}/plans`, pei('v1')));
    expect(
      error(await s.parent.client.post(`/student-plans/${ids.v1}/sign`, { kind: 'signed' })),
    ).toEqual([422, 'plan_not_approved']);
    const approval = { stage: 'initial', decidedOn: '2026-09-20' };
    // A teacher of the class sits in the GLO by right but does not chair it.
    expect(
      error(await s.teacher.client.post(`/student-plans/${ids.v1}/approve`, approval)),
    ).toEqual([403, 'body_role_required']);
    expect(
      error(
        await s.secretary.post(`/student-plans/${ids.v1}/approve`, {
          ...approval,
          decidedOn: '2099-01-01',
        }),
      ),
    ).toEqual([400, 'decided_in_future']);
    ids.a1 = await created(s.secretary.post(`/student-plans/${ids.v1}/approve`, approval));
    expect(error(await s.secretary.post(`/student-plans/${ids.v1}/approve`, approval))).toEqual([
      422,
      'plan_already_approved',
    ]);
    ids.v2 = await created(s.teacher.client.post(`/students/${s.studentId}/plans`, pei('v2')));
    const inForce = (await s.teacher.client.get(`/students/${s.studentId}/plan-measures`)).json();
    expect(inForce.plans).toEqual([expect.objectContaining({ id: ids.v1, approved: true })]);
    expect(inForce.measures.map((m: { text: string }) => m.text)).toEqual(['Mappe (v1)']);
    const versions = (await s.teacher.client.get(`/students/${s.studentId}/plans`)).json();
    expect(
      versions.map((v: { id: string; inForce: boolean; approval: unknown }) => [
        v.id,
        v.inForce,
        v.approval !== null,
      ]),
    ).toEqual([
      [ids.v1, true, true],
      [ids.v2, false, false],
    ]);
  });

  it('wants the GLO of the student for a PEI meeting, and lets the administration annul', async () => {
    const council = await created(
      s.secretary.post('/bodies', {
        schoolYearId: s.yearId,
        kind: 'class_council',
        name: 'Consiglio della 4ª B',
        classGroupId: s.classId,
      }),
    );
    const councilMeeting = await created(
      s.secretary.post(`/bodies/${council}/meetings`, {
        scheduledAt: inDays(10),
        place: 'Aula 1',
        agenda: ['Andamento'],
        notify: false,
      }),
    );
    const approval = { stage: 'interim_review', decidedOn: '2026-10-01' };
    expect(
      error(
        await s.secretary.post(`/student-plans/${ids.v2}/approve`, {
          ...approval,
          meetingId: councilMeeting,
        }),
      ),
    ).toEqual([400, 'wrong_body']);
    ids.a2 = await created(
      s.secretary.post(`/student-plans/${ids.v2}/approve`, {
        ...approval,
        meetingId: ids.gloMeeting,
      }),
    );
    const reason = { reason: 'Data sbagliata' };
    expect(
      error(await s.teacher.client.post(`/student-plan-approvals/${ids.a2}/cancel`, reason)),
    ).toEqual([403, 'role_required']);
    await created(s.secretary.post(`/student-plan-approvals/${ids.a2}/cancel`, reason));
    const versions = (await s.teacher.client.get(`/students/${s.studentId}/plans`)).json();
    expect(versions.find((v: { id: string }) => v.id === ids.v2)?.approval).toBeNull();
  });

  it('records the family’s signature once, with who and when', async () => {
    expect(
      error(await s.teacher.client.post(`/student-plans/${ids.v1}/sign`, { kind: 'signed' })),
    ).toEqual([403, 'plan_signature_denied']);
    await created(s.parent.client.post(`/student-plans/${ids.v1}/sign`, { kind: 'signed' }));
    expect(
      error(await s.parent.client.post(`/student-plans/${ids.v1}/sign`, { kind: 'acknowledged' })),
    ).toEqual([422, 'plan_already_signed']);
    const plan = (await s.parent.client.get(`/student-plans/${ids.v1}`)).json();
    expect(plan.signatures).toEqual([
      expect.objectContaining({
        userId: s.parent.userId,
        displayName: 'Mamma Verdi',
        kind: 'signed',
      }),
    ]);
  });

  it('keeps the PFI to vocational courses, with a tutor named by the presidenza', async () => {
    const pfi = {
      kind: 'pfi',
      schoolYearId: s.yearId,
      sections: { bilancio_iniziale: { text: 'B' } },
    };
    expect(error(await s.teacher.client.post(`/students/${s.studentId}/plans`, pfi))).toEqual([
      422,
      'pfi_not_vocational',
    ]);
    ids.pfi = await created(vocTeacher.client.post(`/students/${ids.vocStudent}/plans`, pfi));
    const templates = (await vocTeacher.client.get('/student-plan-templates')).json();
    expect(templates.pfi.map((x: { key: string }) => x.key)).toContain('bilancio_iniziale');

    const tutor = { schoolYearId: s.yearId, teacherId: vocTeacher.userId };
    const path = `/students/${ids.vocStudent}/pfi-tutors`;
    expect(error(await vocTeacher.client.post(path, tutor))).toEqual([403, 'role_required']);
    expect(
      error(await principal.client.post(path, { ...tutor, teacherId: s.otherTeacher.userId })),
    ).toEqual([400, 'tutor_not_class_teacher']);
    ids.tutor = await created(principal.client.post(path, tutor));
    expect(error(await principal.client.post(path, tutor))).toEqual([422, 'tutor_exists']);
    expect(
      error(await principal.client.post(`/students/${s.studentId}/pfi-tutors`, tutor)),
    ).toEqual([422, 'pfi_not_vocational']);
    await created(
      principal.client.post(`/pfi-tutors/${ids.tutor}/cancel`, { reason: 'Trasferito' }),
    );
    const tutors = (await vocTeacher.client.get(path)).json();
    expect(tutors).toEqual([
      expect.objectContaining({ teacherName: 'Prof. Gialli', cancellation: expect.any(Object) }),
    ]);

    const approval = { stage: 'initial', decidedOn: '2026-10-05' };
    expect(
      error(await vocTeacher.client.post(`/student-plans/${ids.pfi}/approve`, approval)),
    ).toEqual([403, 'council_chair_required']);
    await created(principal.client.post(`/student-plans/${ids.pfi}/approve`, approval));
  });

  it('lists the deadlines for the presidenza and the inclusion referent, never the content', async () => {
    const path = `/plan-deadlines?schoolYearId=${s.yearId}`;
    expect(error(await s.teacher.client.get(path))).toEqual([403, 'role_required']);
    const forReferent = (await referent.client.get(path)).json();
    expect(forReferent.some((r: { kind: string }) => r.kind === 'pfi')).toBe(false);
    expect(
      forReferent.find(
        (r: { studentId: string; kind: string; stage: string }) =>
          r.studentId === s.studentId && r.kind === 'pei' && r.stage === 'initial',
      ),
    ).toMatchObject({ dueOn: '2026-10-31', status: 'done', doneOn: '2026-09-20' });
    const forPrincipal = (await principal.client.get(path)).json();
    expect(
      forPrincipal
        .filter((r: { studentId: string }) => r.studentId === ids.vocStudent)
        .map((r: { stage: string; status: string; dueOn: string }) => [r.stage, r.dueOn, r.status]),
    ).toEqual([
      ['initial', '2027-01-31', 'done'],
      ['final_review', '2027-06-30', 'pending'],
    ]);
    expect(JSON.stringify(forPrincipal)).not.toContain('Mappe');
    const audits = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'student_plan.deadlines'), eq(auditLog.schoolId, s.schoolId)));
    expect(audits).toHaveLength(2);
  });

  it('lets the presidenza move a deadline, with the default elsewhere', async () => {
    const settings = {
      peiInitial: '09-10',
      peiInterim: null,
      peiFinal: null,
      pdpInitial: null,
      pfiInitial: null,
      pfiFinal: null,
    };
    expect(error(await s.teacher.client.post('/school/plan-deadlines', settings))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      (await principal.client.post('/school/plan-deadlines', { ...settings, peiInitial: '02-30' }))
        .statusCode,
    ).toBe(400);
    await created(principal.client.post('/school/plan-deadlines', settings));
    expect((await s.teacher.client.get('/school/plan-deadlines')).json()).toMatchObject({
      peiInitial: '09-10',
      peiFinal: '06-30',
    });
    const rows = (await principal.client.get(`/plan-deadlines?schoolYearId=${s.yearId}`)).json();
    expect(
      rows.find(
        (r: { studentId: string; kind: string; stage: string }) =>
          r.studentId === s.studentId && r.kind === 'pei' && r.stage === 'initial',
      ),
    ).toMatchObject({ dueOn: '2026-09-10', status: 'done_late' });
  });

  // TEST-1: who must be refused.
  it('refuses the signature to an excluded guardian, the PFI tutors to other families and teachers', async () => {
    const excluded = await addMember(s, 'guardian', 'Tutore Escluso');
    const guardianship = await created(
      s.secretary.post('/guardianships', {
        studentId: s.studentId,
        userId: excluded.userId,
        relationship: 'legal_guardian',
      }),
    );
    await created(
      s.secretary.post(`/guardianships/${guardianship}/deny-access`, {
        reason: 'Provvedimento del tribunale',
      }),
    );
    expect(
      error(await excluded.client.post(`/student-plans/${ids.v1}/sign`, { kind: 'signed' })),
    ).toEqual([403, 'not_your_student']);
    const path = `/students/${ids.vocStudent}/pfi-tutors`;
    expect(error(await s.parent.client.get(path))).toEqual([403, 'not_your_student']);
    expect(error(await s.teacher.client.get(path))).toEqual([403, 'not_your_student']);
    const tutor = await created(
      principal.client.post(path, { schoolYearId: s.yearId, teacherId: vocTeacher.userId }),
    );
    expect(
      error(await s.parent.client.post(`/pfi-tutors/${tutor}/cancel`, { reason: 'Errore' })),
    ).toEqual([403, 'role_required']);
    expect(
      error(await s.teacher.client.post(`/pfi-tutors/${tutor}/cancel`, { reason: 'Errore' })),
    ).toEqual([403, 'role_required']);
  });

  it('lists the students one tutors, and every tutor for the office (WEBAPI-14)', async () => {
    const mine = `/me/pfi-tutees?schoolYearId=${s.yearId}`;
    expect((await vocTeacher.client.get(mine)).json()).toEqual([
      {
        tutorId: expect.stringMatching(/^ptr_/),
        studentId: ids.vocStudent,
        givenName: 'Luca',
        familyName: 'Blu',
        classGroupId: ids.vocClass,
        className: '1ª P',
        teacherId: vocTeacher.userId,
        teacherName: 'Prof. Gialli',
      },
    ]);
    expect((await s.teacher.client.get(mine)).json()).toEqual([]);
    expect(error(await s.parent.client.get(mine))).toEqual([403, 'role_required']);
    expect((await vocTeacher.client.get('/me/pfi-tutees')).statusCode).toBe(400);
    const all = `/pfi-tutors?schoolYearId=${s.yearId}`;
    expect(
      (await principal.client.get(all)).json().map((t: { studentId: string }) => t.studentId),
    ).toEqual([ids.vocStudent]);
    expect(error(await vocTeacher.client.get(all))).toEqual([403, 'role_required']);
  });
});
