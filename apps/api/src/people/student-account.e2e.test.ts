import { users } from '@registro/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  as,
  HAS_TEST_DATABASE,
  type Harness,
  identitySession,
  startHarness,
} from '../../test/harness';
import { error, type SchoolFixture, setUpSchool } from '../../test/school';

/** A student linked by the office to the account they sign in with, then reading their register. */
describe.skipIf(!HAS_TEST_DATABASE)('student account, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  const email = 'giulia.verdi.studente@example.test';

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is linked by the office only, once', async () => {
    const link = (client: typeof s.secretary, body: object = { email }) =>
      client.post(`/students/${s.studentId}/account`, body);
    expect(error(await link(s.teacher.client))).toEqual([403, 'role_required']);
    expect(error(await link(s.parent.client))).toEqual([403, 'role_required']);
    // A parent's account is not the child's.
    const [mother] = await h.auth.db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, s.parent.userId));
    expect(error(await link(s.secretary, { email: mother?.email }))).toEqual([
      422,
      'account_has_other_roles',
    ]);
    const linked = await link(s.secretary);
    expect(linked.statusCode).toBe(201);
    expect(linked.json()).toMatchObject({ studentId: s.studentId });
    expect(error(await link(s.secretary, { email: 'altro@example.test' }))).toEqual([
      422,
      'student_has_account',
    ]);

    // Signed in with SPID, the student reads their own record and nobody else's.
    const student = as(h, await identitySession(h, linked.json().userId, 'spid'), s.schoolId);
    expect((await student.get(`/students/${s.studentId}/overview`)).statusCode).toBe(200);
    expect((await student.get('/me/students')).json()).toEqual([
      expect.objectContaining({ id: s.studentId }),
    ]);
  });
});
