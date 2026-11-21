import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { expectAccessiblePdf } from '../../test/pdf-ua';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

/** From the final scrutinio to September: outcome, debts, recovery, completion, documents. */
describe.skipIf(!HAS_TEST_DATABASE)('final outcomes, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let coordinator: { userId: string; client: Client };
  let otherCoordinator: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const outcome = (extra: Record<string, unknown>) =>
    coordinator.client.post(`/scrutinies/${ids.scrutiny}/outcomes`, {
      studentId: s.studentId,
      ...extra,
    });

  beforeAll(async () => {
    h = await startHarness();
    // Third year: the credit starts, the judgement can be suspended.
    s = await setUpSchool(h, { level: 3 });
    coordinator = await addMember(s, 'teacher', 'Prof. Gialli');
    otherCoordinator = await addMember(s, 'class_coordinator', 'Prof. Neri');
    for (const teacherId of [coordinator.userId, otherCoordinator.userId])
      await created(
        s.secretary.post('/teachings', {
          schoolYearId: s.yearId,
          teacherId,
          classGroupId: s.classId,
          subjectId: s.otherSubjectId,
        }),
      );
    const periodId = await created(
      s.secretary.post(`/school-years/${s.yearId}/periods`, {
        kind: 'other',
        ordinal: 1,
        name: 'Anno',
        startsOn: '2026-09-14',
        endsOn: '2027-06-10',
      }),
    );
    const grade = (client: Client, subjectId: string, written: string) =>
      created(
        client.post('/grades', {
          studentId: s.studentId,
          subjectId,
          date: '2027-03-01',
          kind: 'written',
          written,
        }),
      );
    await grade(s.teacher.client, s.subjectId, '7');
    await grade(coordinator.client, s.otherSubjectId, '4');
    ids.periodId = periodId;
  });

  afterAll(async () => {
    await h?.close();
  });

  it('has a coordinator per class, designated by the administration', async () => {
    expect(
      error(
        await s.secretary.post(`/classes/${s.classId}/coordinator`, {
          teacherId: s.otherTeacher.userId,
        }),
      ),
    ).toEqual([400, 'not_a_class_teacher']);
    await created(
      s.secretary.post(`/classes/${s.classId}/coordinator`, { teacherId: coordinator.userId }),
    );
    // A coordinator by role who is not the one of this class no longer chairs its council.
    expect(
      error(
        await otherCoordinator.client.post('/scrutinies', {
          periodId: ids.periodId,
          classGroupId: s.classId,
        }),
      ),
    ).toEqual([403, 'council_chair_required']);
    ids.scrutiny = await created(
      coordinator.client.post('/scrutinies', { periodId: ids.periodId, classGroupId: s.classId }),
    );
  });

  it('proposes and checks the outcome from the grades', async () => {
    expect(error(await outcome({ outcome: 'admitted' }))).toEqual([422, 'scrutiny_incomplete']);
    await created(
      coordinator.client.post(`/scrutinies/${ids.scrutiny}/behaviour`, {
        studentId: s.studentId,
        grade: 8,
      }),
    );
    const board = (await s.teacher.client.get(`/scrutinies/${ids.scrutiny}/board`)).json();
    expect(board.students[0]).toMatchObject({
      proposedOutcome: 'suspended_judgement',
      outcome: null,
      validity: 'unknown',
    });
    expect(error(await outcome({ outcome: 'admitted' }))).toEqual([400, 'insufficient_grades']);
    expect(error(await outcome({ outcome: 'suspended_judgement' }))).toEqual([
      400,
      'debts_required',
    ]);
    expect(error(await outcome({ outcome: 'not_admitted' }))).toEqual([400, 'motivation_required']);
    expect(error(await outcome({ outcome: 'year_not_valid' }))).toEqual([400, 'year_valid']);
    await created(
      outcome({
        outcome: 'suspended_judgement',
        debts: [{ subjectId: s.otherSubjectId, note: 'Equazioni di secondo grado' }],
      }),
    );
    expect(
      error(
        await s.teacher.client.post(`/scrutinies/${ids.scrutiny}/outcomes`, {
          studentId: s.studentId,
          outcome: 'admitted',
        }),
      ),
    ).toEqual([403, 'council_chair_required']);
  });

  it('closes without a credit for the suspended student, and shows the report card', async () => {
    await created(coordinator.client.post(`/scrutinies/${ids.scrutiny}/close`, {}));
    expect(error(await outcome({ outcome: 'admitted' }))).toEqual([422, 'scrutiny_closed']);
    const card = (
      await s.parent.client.get(`/scrutinies/${ids.scrutiny}/report-cards/${s.studentId}`)
    ).json();
    // REG-9: the hours of absence per subject, shown by default.
    expect(
      card.subjects.every((x: { absentMinutes: unknown }) => typeof x.absentMinutes === 'number'),
    ).toBe(true);
    expect(card).toMatchObject({
      className: '3ª B',
      schoolYear: '2026/27',
      outcome: 'suspended_judgement',
      credit: null,
      behaviourGrade: 8,
      debts: [
        {
          subjectName: 'Matematica',
          grade: 4,
          note: 'Equazioni di secondo grado',
          recoveryGrade: null,
        },
      ],
      deferred: null,
    });
    expect(card.subjects.map((x: { grade: number }) => x.grade)).toEqual([4, 7]);
    // The same pagella as a PDF, for the family; never for a stranger.
    const pdf = await s.parent.client.get(
      `/scrutinies/${ids.scrutiny}/report-cards/${s.studentId}/pdf`,
    );
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expectAccessiblePdf(
      pdf.rawPayload,
      `Pagella di ${card.student.givenName} ${card.student.familyName}`,
    );
    expect(
      error(
        await s.otherTeacher.client.get(
          `/scrutinies/${ids.scrutiny}/report-cards/${s.studentId}/pdf`,
        ),
      ),
    ).toEqual([403, 'not_your_student']);
    // The family finds it among the student's report cards; another teacher does not.
    expect((await s.parent.client.get(`/students/${s.studentId}/report-cards`)).json()).toEqual([
      expect.objectContaining({ scrutinyId: ids.scrutiny, className: '3ª B', isFinal: true }),
    ]);
    expect(error(await s.otherTeacher.client.get(`/students/${s.studentId}/report-cards`))).toEqual(
      [403, 'not_your_student'],
    );
    const debts = (await s.parent.client.get(`/students/${s.studentId}/debts`)).json();
    expect(debts).toHaveLength(1);
    ids.debt = debts[0].id;
    expect(error(await s.otherTeacher.client.get(`/scrutinies/${ids.scrutiny}/board`))).toEqual([
      403,
      'not_your_class',
    ]);
  });

  it('records the recovery test and completes the scrutinio in September', async () => {
    const recovery = (client: Client, extra: Record<string, unknown> = {}) =>
      client.post('/recovery-results', {
        debtId: ids.debt,
        heldOn: '2027-09-01',
        grade: 6,
        ...extra,
      });
    expect(error(await recovery(s.teacher.client))).toEqual([403, 'not_your_subject']);
    expect(error(await recovery(coordinator.client, { heldOn: '2027-06-01' }))).toEqual([
      400,
      'recovery_before_scrutiny',
    ]);
    const complete = (extra: Record<string, unknown> = {}) =>
      coordinator.client.post(`/scrutinies/${ids.scrutiny}/completions`, {
        studentId: s.studentId,
        outcome: 'admitted',
        decidedOn: '2027-09-03',
        ...extra,
      });
    expect(error(await complete())).toEqual([400, 'recovery_missing']);
    ids.recovery = await created(recovery(coordinator.client));
    ids.deferred = await created(complete());
    // The admission rests on the recovery test: that test is not annulled under it.
    expect(
      error(
        await s.secretary.post(`/recovery-results/${ids.recovery}/cancel`, { reason: 'errore' }),
      ),
    ).toEqual([422, 'outcome_completed']);
    // (7 + 6 recovered + behaviour 8) / 3 = 7: third year, 6 < M ≤ 7 → band 8–9, lower end.
    const card = (
      await s.parent.client.get(`/scrutinies/${ids.scrutiny}/report-cards/${s.studentId}`)
    ).json();
    expect(card.deferred).toEqual({ outcome: 'admitted', decidedOn: '2027-09-03', credit: 8 });
    expect(card.debts[0].recoveryGrade).toBe(6);
    expect(error(await complete())).toEqual([409, 'already_exists']);
  });

  it('keeps the minutes in versions until one is approved', async () => {
    await created(coordinator.client.post(`/scrutinies/${ids.scrutiny}/minutes`, {}));
    const [draft] = (await s.teacher.client.get(`/scrutinies/${ids.scrutiny}/minutes`)).json();
    expect(draft.body).toContain('Verdi Giulia: giudizio sospeso (carenze: Matematica)');
    await created(
      coordinator.client.post(`/scrutinies/${ids.scrutiny}/minutes`, {
        body: `${draft.body}\n\nIl consiglio approva all’unanimità.`,
      }),
    );
    expect(
      error(await coordinator.client.post(`/scrutinies/${ids.scrutiny}/minutes/1/approve`, {})),
    ).toEqual([422, 'minutes_not_latest']);
    await created(coordinator.client.post(`/scrutinies/${ids.scrutiny}/minutes/2/approve`, {}));
    expect(
      error(
        await coordinator.client.post(`/scrutinies/${ids.scrutiny}/minutes`, {
          body: 'Ancora un testo.',
        }),
      ),
    ).toEqual([422, 'minutes_approved']);
    const versions = (await s.teacher.client.get(`/scrutinies/${ids.scrutiny}/minutes`)).json();
    expect(versions.map((v: { approvedAt: string | null }) => v.approvedAt !== null)).toEqual([
      false,
      true,
    ]);
  });

  // TEST-1: who must be refused, endpoint by endpoint.
  it('refuses the coordinator, report cards, debts, completions and minutes to who has no part', async () => {
    const stranger = await addMember(s, 'guardian', 'Genitore Estraneo');
    const excluded = await addMember(s, 'guardian', 'Papà Escluso');
    const guardianship = await created(
      s.secretary.post('/guardianships', {
        studentId: s.studentId,
        userId: excluded.userId,
        relationship: 'father',
      }),
    );
    await created(
      s.secretary.post(`/guardianships/${guardianship}/deny-access`, {
        reason: 'Provvedimento del tribunale',
      }),
    );
    expect(
      error(
        await s.teacher.client.post(`/classes/${s.classId}/coordinator`, {
          teacherId: s.teacher.userId,
        }),
      ),
    ).toEqual([403, 'role_required']);
    const card = `/scrutinies/${ids.scrutiny}/report-cards/${s.studentId}`;
    expect(error(await stranger.client.get(card))).toEqual([403, 'not_your_student']);
    expect(error(await excluded.client.get(card))).toEqual([403, 'not_your_student']);
    const debts = `/students/${s.studentId}/debts`;
    expect(error(await stranger.client.get(debts))).toEqual([403, 'not_your_student']);
    expect(error(await s.otherTeacher.client.get(debts))).toEqual([403, 'not_your_student']);
    expect(
      error(
        await s.teacher.client.post(`/scrutinies/${ids.scrutiny}/completions`, {
          studentId: s.studentId,
          outcome: 'admitted',
          decidedOn: '2027-09-03',
        }),
      ),
    ).toEqual([403, 'council_chair_required']);
    expect(
      error(
        await s.teacher.client.post(`/deferred-outcomes/${ids.deferred}/cancel`, {
          reason: 'errore',
        }),
      ),
    ).toEqual([403, 'role_required']);
    const minutes = `/scrutinies/${ids.scrutiny}/minutes`;
    expect(error(await s.otherTeacher.client.get(minutes))).toEqual([403, 'not_your_class']);
    expect(error(await s.parent.client.get(minutes))).toEqual([403, 'not_your_class']);
  });
});
