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

/**
 * Special-category data (GDPR art. 9): plans, health notes. Today every role that runs the
 * register (`register.admin`, which since 21/10 includes the DSGA and the students office) reads
 * and writes them. The specification of SEC-1: a dedicated capability decides.
 */
describe.skipIf(!HAS_TEST_DATABASE)('special-category data, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let dsga: { userId: string; client: Client };
  let planId: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    dsga = await addMember(s, 'dsga', 'DSGA Ferri');
    planId = await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pei',
        schoolYearId: s.yearId,
        sections: { quadro_informativo: { text: 'Quadro informativo di prova' } },
        measures: [{ kind: 'compensatory', text: 'Mappe concettuali' }],
      }),
    );
    await created(
      s.secretary.post(`/students/${s.studentId}/health-notes`, {
        kind: 'life_saving_medication',
        text: 'Farmaco salvavita di prova',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lets the principal and the class teachers read the plan', async () => {
    expect((await principal.client.get(`/student-plans/${planId}`)).statusCode).toBe(200);
    expect((await s.teacher.client.get(`/student-plans/${planId}`)).statusCode).toBe(200);
  });

  // TASK SEC-1: togli lo skip e fallo passare.
  it.skip('keeps plans and health notes from the DSGA, who runs the accounts', async () => {
    expect(error(await dsga.client.get(`/student-plans/${planId}`))[0]).toBe(403);
    expect(error(await dsga.client.get(`/students/${s.studentId}/plans`))[0]).toBe(403);
    expect(error(await dsga.client.get(`/students/${s.studentId}/health-notes`))[0]).toBe(403);
    expect(error(await dsga.client.get(`/students/${s.studentId}/disciplinary-measures`))[0]).toBe(
      403,
    );
  });
});
