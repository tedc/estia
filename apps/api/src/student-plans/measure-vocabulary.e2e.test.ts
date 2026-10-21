import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { error, type SchoolFixture, setUpSchool } from '../../test/school';

/** The common measures of a PDP or PEI are proposed with a stable code to who writes a plan. */
describe.skipIf(!HAS_TEST_DATABASE)('vocabulary of the common plan measures', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lists the common measures for the staff, not for families', async () => {
    const list = (await s.teacher.client.get('/plan-measure-vocabulary')).json();
    expect(list).toContainEqual({
      code: 'extra_time',
      kind: 'dispensatory',
      text: 'Tempi più lunghi per le verifiche scritte (fino al 30% in più)',
    });
    expect(new Set(list.map((m: { code: string }) => m.code)).size).toBe(list.length);
    expect(error(await s.parent.client.get('/plan-measure-vocabulary'))).toEqual([
      403,
      'role_required',
    ]);
  });
});
