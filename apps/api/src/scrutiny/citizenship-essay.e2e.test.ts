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

/** Suspended with 6 in behaviour: September needs the elaborato di cittadinanza (SCR-5). */
describe.skipIf(!HAS_TEST_DATABASE)('citizenship essay for behaviour 6, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let coordinator: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const essay = (client: Client, extra: Record<string, unknown> = {}) =>
    client.post(`/scrutinies/${ids.scrutiny}/citizenship-essays`, {
      studentId: s.studentId,
      topic: 'Il rispetto delle regole nella comunità scolastica',
      heldOn: '2027-09-01',
      grade: 7,
      ...extra,
    });
  const complete = () =>
    coordinator.client.post(`/scrutinies/${ids.scrutiny}/completions`, {
      studentId: s.studentId,
      outcome: 'admitted',
      decidedOn: '2027-09-03',
    });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h, { level: 3 });
    coordinator = await addMember(s, 'teacher', 'Prof. Gialli');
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
    const periodId = await created(
      s.secretary.post(`/school-years/${s.yearId}/periods`, {
        kind: 'other',
        ordinal: 1,
        name: 'Anno',
        startsOn: '2026-09-14',
        endsOn: '2027-06-10',
      }),
    );
    for (const [client, subjectId] of [
      [s.teacher.client, s.subjectId],
      [coordinator.client, s.otherSubjectId],
    ] as const)
      await created(
        client.post('/grades', {
          studentId: s.studentId,
          subjectId,
          date: '2027-03-01',
          kind: 'written',
          written: '7',
        }),
      );
    ids.scrutiny = await created(
      coordinator.client.post('/scrutinies', { periodId, classGroupId: s.classId }),
    );
    await created(
      coordinator.client.post(`/scrutinies/${ids.scrutiny}/behaviour`, {
        studentId: s.studentId,
        grade: 6,
      }),
    );
    // Sufficient everywhere, 6 in behaviour: suspended without debts.
    await created(
      coordinator.client.post(`/scrutinies/${ids.scrutiny}/outcomes`, {
        studentId: s.studentId,
        outcome: 'suspended_judgement',
      }),
    );
    await created(coordinator.client.post(`/scrutinies/${ids.scrutiny}/close`, {}));
  });

  afterAll(async () => {
    await h?.close();
  });

  it('waits for the essay, evaluated by the council, and wants it sufficient', async () => {
    expect(error(await complete())).toEqual([400, 'essay_missing']);
    expect(error(await essay(s.teacher.client))).toEqual([403, 'council_chair_required']);
    expect(error(await essay(coordinator.client, { heldOn: '2027-06-01' }))).toEqual([
      400,
      'essay_before_scrutiny',
    ]);
    const weak = await created(essay(coordinator.client, { grade: 5 }));
    expect(error(await essay(coordinator.client))).toEqual([409, 'already_exists']);
    expect(error(await complete())).toEqual([400, 'essay_insufficient']);
    await created(s.secretary.post(`/citizenship-essays/${weak}/cancel`, { reason: 'Errore' }));
    const good = await created(essay(coordinator.client));
    await created(complete());
    expect(
      error(await s.secretary.post(`/citizenship-essays/${good}/cancel`, { reason: 'Errore' })),
    ).toEqual([422, 'outcome_completed']);
  });
});
