import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

// TASK PLAN-1: togli lo skip e fallo passare.
// A vocabulary of frequent measures (mappe concettuali, tempi aggiuntivi, calcolatrice, dispensa
// dalla lettura ad alta voce…) with a stable code, proposed when writing a PEI or PDP. The list
// lives in the domain (`PLAN_MEASURE_CATALOGUE`) and in contracts, kept equal by a test in
// `apps/api/src/common/vocabulary.test.ts` like `PLAN_MEASURE_KINDS`. Codes are added, never renamed.
describe.skip('catalogue of common plan measures (PLAN-1)', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('proposes the frequent measures with a stable code, to the staff only', async () => {
    expect(error(await s.parent.client.get('/student-plan-measure-catalogue'))).toEqual([
      403,
      'role_required',
    ]);
    const catalogue = (await s.teacher.client.get('/student-plan-measure-catalogue')).json();
    expect(catalogue.length).toBeGreaterThan(5);
    for (const item of catalogue)
      expect(item).toMatchObject({
        code: expect.stringMatching(/^[a-z][a-z0-9_]+$/),
        kind: expect.stringMatching(/^(compensatory|dispensatory)$/),
        text: expect.any(String),
      });
    expect(new Set(catalogue.map((m: { code: string }) => m.code)).size).toBe(catalogue.length);
  });

  it('keeps the code of a measure taken from the catalogue, and refuses an unknown one', async () => {
    const [first] = (await s.teacher.client.get('/student-plan-measure-catalogue')).json();
    const plan = (measures: unknown[]) =>
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pdp',
        schoolYearId: s.yearId,
        sections: {},
        measures,
      });
    expect(
      error(await plan([{ kind: 'compensatory', text: 'Altro', code: 'non_esiste' }])),
    ).toEqual([400, 'unknown_measure_code']);
    const id = await created(plan([{ kind: first.kind, text: first.text, code: first.code }]));
    const version = (await s.teacher.client.get(`/student-plans/${id}`)).json();
    expect(version.measures).toEqual([expect.objectContaining({ code: first.code })]);
    // A free measure, written by hand, has no code.
    const free = await created(plan([{ kind: 'compensatory', text: 'Lettore vocale in classe' }]));
    const freeVersion = (await s.teacher.client.get(`/student-plans/${free}`)).json();
    expect(freeVersion.measures[0].code ?? null).toBeNull();
  });
});
