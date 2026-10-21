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

/** Proposals and credits are computed, not retyped; closing freezes the scrutinio. */
describe.skipIf(!HAS_TEST_DATABASE)('scrutini, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let coordinator: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const grade = (client: Client, subjectId: string, date: string, written: string) =>
    created(
      client.post('/grades', { studentId: s.studentId, subjectId, date, kind: 'written', written }),
    );

  beforeAll(async () => {
    h = await startHarness();
    // A fifth-year class: the final scrutinio assigns the school credit.
    s = await setUpSchool(h, { level: 5 });
    coordinator = await addMember(s, 'class_coordinator', 'Prof. Gialli');
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: coordinator.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    ids.first = await created(
      s.secretary.post(`/school-years/${s.yearId}/periods`, {
        kind: 'semester',
        ordinal: 1,
        name: 'Primo quadrimestre',
        startsOn: '2026-09-14',
        endsOn: '2027-01-31',
      }),
    );
    ids.second = await created(
      s.secretary.post(`/school-years/${s.yearId}/periods`, {
        kind: 'semester',
        ordinal: 2,
        name: 'Secondo quadrimestre',
        startsOn: '2027-02-01',
        endsOn: '2027-06-10',
      }),
    );
    await grade(s.teacher.client, s.subjectId, '2026-10-19', '6½');
    await grade(s.teacher.client, s.subjectId, '2027-03-01', '7');
    await grade(s.teacher.client, s.subjectId, '2027-03-08', '8');
    await grade(coordinator.client, s.otherSubjectId, '2027-03-02', '6-');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is opened by the coordinator of the class, not by a teacher', async () => {
    expect(
      error(
        await s.teacher.client.post('/scrutinies', {
          periodId: ids.first,
          classGroupId: s.classId,
        }),
      ),
    ).toEqual([403, 'council_chair_required']);
    ids.firstScrutiny = await created(
      coordinator.client.post('/scrutinies', { periodId: ids.first, classGroupId: s.classId }),
    );
    expect(
      error(
        await coordinator.client.post('/scrutinies', {
          periodId: ids.first,
          classGroupId: s.classId,
        }),
      ),
    ).toEqual([409, 'already_exists']);
  });

  it('prefills proposals from the weighted average of the period', async () => {
    const scrutiny = (await s.teacher.client.get(`/scrutinies/${ids.firstScrutiny}`)).json();
    expect(scrutiny).toMatchObject({ isFinal: false, closedAt: null });
    expect(scrutiny.students[0].grades).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ subjectId: s.subjectId, average: 6.5, proposedGrade: 7 }),
        expect.objectContaining({
          subjectId: s.otherSubjectId,
          average: null,
          proposedGrade: null,
        }),
      ]),
    );
  });

  it("rounds with the school's rule", async () => {
    // From 0.8 up: 7.5 stays 7, 5.75 stays 5. The presidenza sets it after the collegio.
    const principal = await addMember(s, 'principal', 'Dirigente');
    await created(
      principal.client.post('/school/scrutiny-settings', {
        gradeProposalThreshold: 0.8,
        maxDebtSubjects: 3,
      }),
    );
    ids.final = await created(
      coordinator.client.post('/scrutinies', { periodId: ids.second, classGroupId: s.classId }),
    );
    const scrutiny = (await s.teacher.client.get(`/scrutinies/${ids.final}`)).json();
    expect(scrutiny.isFinal).toBe(true);
    const bySubject = Object.fromEntries(
      scrutiny.students[0].grades.map((g: { subjectId: string }) => [g.subjectId, g]),
    );
    expect(bySubject[s.subjectId]).toMatchObject({ average: 7.5, proposedGrade: 7 });
    expect(bySubject[s.otherSubjectId]).toMatchObject({ average: 5.75, proposedGrade: 5 });
  });

  it('lets each teacher change only the proposal of their subject', async () => {
    const set = (client: Client, subjectId: string, value: number) =>
      client.post(`/scrutinies/${ids.final}/grades`, {
        studentId: s.studentId,
        subjectId,
        grade: value,
      });
    await created(set(s.teacher.client, s.subjectId, 8));
    expect(error(await set(s.teacher.client, s.otherSubjectId, 9))).toEqual([
      403,
      'not_your_class',
    ]);
    await created(set(coordinator.client, s.otherSubjectId, 6));
    expect(error(await set(coordinator.client, s.otherSubjectId, 11))).toEqual([
      400,
      'validation_failed',
    ]);
  });

  it('needs the behaviour grade from the council before closing', async () => {
    expect(error(await coordinator.client.post(`/scrutinies/${ids.final}/close`, {}))).toEqual([
      422,
      'scrutiny_incomplete',
    ]);
    expect(
      error(
        await s.teacher.client.post(`/scrutinies/${ids.final}/behaviour`, {
          studentId: s.studentId,
          grade: 8,
        }),
      ),
    ).toEqual([403, 'council_chair_required']);
    await created(
      coordinator.client.post(`/scrutinies/${ids.final}/behaviour`, {
        studentId: s.studentId,
        grade: 8,
      }),
    );
  });

  it('keeps the upper end of the band for behaviour of at least 9', async () => {
    expect(error(await coordinator.client.post(`/scrutinies/${ids.final}/close`, {}))).toEqual([
      422,
      'outcome_missing',
    ]);
    await created(
      coordinator.client.post(`/scrutinies/${ids.final}/outcomes`, {
        studentId: s.studentId,
        outcome: 'admitted',
      }),
    );
    expect(
      error(
        await coordinator.client.post(`/scrutinies/${ids.final}/close`, {
          upperBandStudentIds: [s.studentId],
        }),
      ),
    ).toEqual([422, 'credit_upper_band_not_allowed']);
  });

  it('closes with the final average and the credit of Allegato A, then freezes', async () => {
    await created(coordinator.client.post(`/scrutinies/${ids.final}/close`, {}));
    const scrutiny = (await s.teacher.client.get(`/scrutinies/${ids.final}`)).json();
    // (8 + 6 + behaviour 8) / 3 = 7.33: fifth year, 7 < M ≤ 8 → band 11–12, lower end.
    expect(scrutiny.students[0]).toMatchObject({
      behaviourGrade: 8,
      finalAverage: 7.33,
      credit: 11,
    });
    expect(scrutiny.closedAt).not.toBeNull();
    expect(
      error(
        await s.teacher.client.post(`/scrutinies/${ids.final}/grades`, {
          studentId: s.studentId,
          subjectId: s.subjectId,
          grade: 9,
        }),
      ),
    ).toEqual([422, 'scrutiny_closed']);
    expect(error(await coordinator.client.post(`/scrutinies/${ids.final}/close`, {}))).toEqual([
      422,
      'scrutiny_closed',
    ]);
  });

  it('is for the class council only', async () => {
    expect(error(await s.parent.client.get(`/scrutinies/${ids.final}`))).toEqual([
      403,
      'not_your_class',
    ]);
    expect(error(await s.otherTeacher.client.get(`/scrutinies/${ids.final}`))).toEqual([
      403,
      'not_your_class',
    ]);
    expect(
      (await s.teacher.client.get(`/classes/${s.classId}/scrutinies`))
        .json()
        .map((x: { id: string }) => x.id),
    ).toEqual([ids.firstScrutiny, ids.final]);
  });
});
