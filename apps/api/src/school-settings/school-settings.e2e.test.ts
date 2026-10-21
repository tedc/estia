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

const DAY = '2026-10-21';

/** The school's pass mark: set by the presidenza, used by the teacher's cockpit. */
describe.skipIf(!HAS_TEST_DATABASE)('grade settings, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    // 6 and 5½: an average of 5,75.
    for (const written of ['6', '5½'])
      await created(
        s.teacher.client.post('/grades', {
          studentId: s.studentId,
          subjectId: s.subjectId,
          date: DAY,
          kind: 'oral',
          written,
        }),
      );
  });

  afterAll(async () => {
    await h?.close();
  });

  const atRisk = async () =>
    (await s.teacher.client.get(`/me/today?date=${DAY}`)).json().studentsAtRisk;

  it('flags an average under 6 by default', async () => {
    expect((await s.teacher.client.get('/school/grade-settings')).json()).toEqual({ passMark: 6 });
    expect(await atRisk()).toMatchObject([
      { studentId: s.studentId, reasons: [{ kind: 'low_average', average: 5.75 }] },
    ]);
  });

  it('follows the pass mark the presidenza sets', async () => {
    expect(error(await s.teacher.client.post('/school/grade-settings', { passMark: 5.5 }))).toEqual(
      [403, 'role_required'],
    );
    expect(error(await s.parent.client.get('/school/grade-settings'))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await principal.client.post('/school/grade-settings', { passMark: 11 }))).toEqual([
      400,
      'validation_failed',
    ]);
    await created(principal.client.post('/school/grade-settings', { passMark: 5.5 }));
    expect((await s.teacher.client.get('/school/grade-settings')).json()).toEqual({
      passMark: 5.5,
    });
    expect(await atRisk()).toEqual([]);
  });

  it('lets the presidenza turn the password off for teachers, not for itself', async () => {
    expect((await s.teacher.client.get('/me/school')).statusCode).toBe(200);
    expect(
      error(
        await s.teacher.client.post('/school/sign-in-settings', {
          passwordDisabledFor: ['teacher'],
        }),
      ),
    ).toEqual([403, 'role_required']);
    // Signed in with a password, the principal would lock themselves out.
    expect(
      error(
        await principal.client.post('/school/sign-in-settings', {
          passwordDisabledFor: ['principal'],
        }),
      ),
    ).toEqual([422, 'locks_yourself_out']);
    await created(
      principal.client.post('/school/sign-in-settings', { passwordDisabledFor: ['teacher'] }),
    );
    expect((await principal.client.get('/school/sign-in-settings')).json()).toEqual({
      passwordDisabledFor: ['teacher'],
    });
    // The teacher's password session no longer acts in the school: SPID or CIE from now on.
    expect(error(await s.teacher.client.get('/me/school'))).toEqual([
      403,
      'sign_in_method_not_allowed',
    ]);
    // The office keeps its password.
    expect((await s.secretary.get('/me/school')).statusCode).toBe(200);
  });
});
