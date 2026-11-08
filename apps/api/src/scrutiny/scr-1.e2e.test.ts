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

// SCR-1: proposals are computed when the scrutinio opens; a grade recorded afterwards changes them only
// with an explicit recalculation by the council chair (`POST /scrutinies/:id/recompute`), which
// keeps the proposals a teacher already changed by hand (unless the school chose to replace them)
// and is refused once the scrutinio closed.
describe.skipIf(!HAS_TEST_DATABASE)('scrutinio: recalculating the proposals (SCR-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let coordinator: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const grade = (date: string, written: string) =>
    created(
      s.teacher.client.post('/grades', {
        studentId: s.studentId,
        subjectId: s.subjectId,
        date,
        kind: 'written',
        written,
      }),
    );
  const proposal = async () => {
    const scrutiny = (await s.teacher.client.get(`/scrutinies/${ids.scrutiny}`)).json();
    return scrutiny.students[0].grades.find(
      (g: { subjectId: string }) => g.subjectId === s.subjectId,
    );
  };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    coordinator = await addMember(s, 'class_coordinator', 'Prof. Gialli');
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: coordinator.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    ids.period = await created(
      s.secretary.post(`/school-years/${s.yearId}/periods`, {
        kind: 'other',
        ordinal: 1,
        name: 'Anno',
        startsOn: '2026-09-14',
        endsOn: '2027-06-10',
      }),
    );
    await grade('2027-03-01', '6');
    ids.scrutiny = await created(
      coordinator.client.post('/scrutinies', { periodId: ids.period, classGroupId: s.classId }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('keeps the proposal until the chair recalculates it', async () => {
    await grade('2027-03-10', '8');
    expect(await proposal()).toMatchObject({ average: 6, proposedGrade: 6 });
    expect(error(await s.teacher.client.post(`/scrutinies/${ids.scrutiny}/recompute`, {}))).toEqual(
      [403, 'council_chair_required'],
    );
    await created(coordinator.client.post(`/scrutinies/${ids.scrutiny}/recompute`, {}));
    expect(await proposal()).toMatchObject({ average: 7, proposedGrade: 7 });
  });

  it('never overwrites a proposal a teacher writes while the chair recalculates', async () => {
    await grade('2027-03-15', '9');
    const [teacherAnswer, chairAnswer] = await Promise.all([
      s.teacher.client.post(`/scrutinies/${ids.scrutiny}/grades`, {
        studentId: s.studentId,
        subjectId: s.subjectId,
        grade: 9,
      }),
      coordinator.client.post(`/scrutinies/${ids.scrutiny}/recompute`, {}),
    ]);
    expect([teacherAnswer.statusCode, chairAnswer.statusCode]).toEqual([201, 201]);
    expect(await proposal()).toMatchObject({ proposedGrade: 9, updatedBy: s.teacher.userId });
  });

  it('keeps a proposal changed by hand, and never recalculates after closing', async () => {
    await created(
      s.teacher.client.post(`/scrutinies/${ids.scrutiny}/grades`, {
        studentId: s.studentId,
        subjectId: s.subjectId,
        grade: 9,
      }),
    );
    await grade('2027-03-20', '4');
    await created(coordinator.client.post(`/scrutinies/${ids.scrutiny}/recompute`, {}));
    expect(await proposal()).toMatchObject({ proposedGrade: 9 });
    for (const subjectId of [s.otherSubjectId])
      await created(
        coordinator.client.post(`/scrutinies/${ids.scrutiny}/grades`, {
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
    expect(
      error(await coordinator.client.post(`/scrutinies/${ids.scrutiny}/recompute`, {})),
    ).toEqual([422, 'scrutiny_closed']);
  });
});

describe.skipIf(!HAS_TEST_DATABASE)(
  'scrutinio: the school replaces the teachers’ proposals (SCR-1)',
  () => {
    let h: Harness;
    let s: SchoolFixture;
    let principal: { userId: string; client: Client };
    let coordinator: { userId: string; client: Client };
    let scrutinyId: string;
    const path = '/school/scrutiny-settings';
    const grade = (date: string, written: string) =>
      created(
        s.teacher.client.post('/grades', {
          studentId: s.studentId,
          subjectId: s.subjectId,
          date,
          kind: 'written',
          written,
        }),
      );

    beforeAll(async () => {
      h = await startHarness();
      s = await setUpSchool(h);
      principal = await addMember(s, 'principal', 'Dirigente');
      coordinator = await addMember(s, 'class_coordinator', 'Prof. Gialli');
      await created(
        s.secretary.post('/teachings', {
          schoolYearId: s.yearId,
          teacherId: coordinator.userId,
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
      await grade('2027-03-01', '6');
      scrutinyId = await created(
        coordinator.client.post('/scrutinies', { periodId, classGroupId: s.classId }),
      );
    });

    afterAll(async () => {
      await h?.close();
    });

    it('keeps them by default, and an older client leaves the choice as it is', async () => {
      const settings = (await s.teacher.client.get(path)).json();
      expect(settings.recomputeKeepsEdited).toBe(true);
      await created(principal.client.post(path, { ...settings, recomputeKeepsEdited: false }));
      const { recomputeKeepsEdited: _, ...older } = settings;
      await created(principal.client.post(path, older));
      expect((await s.teacher.client.get(path)).json().recomputeKeepsEdited).toBe(false);
    });

    it('replaces a proposal changed by hand with the computed one', async () => {
      await created(
        s.teacher.client.post(`/scrutinies/${scrutinyId}/grades`, {
          studentId: s.studentId,
          subjectId: s.subjectId,
          grade: 9,
        }),
      );
      await grade('2027-03-10', '8');
      const answer = await coordinator.client.post(`/scrutinies/${scrutinyId}/recompute`, {});
      expect(answer.json()).toMatchObject({ id: scrutinyId, changed: 1, keptByHand: 0 });
      const scrutiny = (await s.teacher.client.get(`/scrutinies/${scrutinyId}`)).json();
      const row = scrutiny.students[0].grades.find(
        (g: { subjectId: string }) => g.subjectId === s.subjectId,
      );
      expect(row).toMatchObject({ average: 7, proposedGrade: 7, updatedBy: null });
      expect(row.recomputedAt).toEqual(expect.any(String));
    });
  },
);
