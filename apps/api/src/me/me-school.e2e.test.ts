import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { type SchoolFixture, setUpSchool } from '../../test/school';

/** `GET /me/school` gives the school's name and ministry code for its public links (WEBAPI-12). */
describe.skipIf(!HAS_TEST_DATABASE)('my school context (WEBAPI-12)', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('has the name and the ministry code of the school, for staff and families', async () => {
    for (const client of [s.secretary, s.parent.client]) {
      const response = await client.get('/me/school');
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        schoolId: s.schoolId,
        schoolName: 'Istituto di prova',
        ministryCode: `TEST${s.schoolId.slice(-8)}`,
      });
    }
  });
});
