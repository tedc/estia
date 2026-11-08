import { auditLog } from '@registro/db';
import { and, eq } from 'drizzle-orm';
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
 * CONF-8: the school chooses which registers of deliberations the whole staff reads; by default
 * the teachers' board, the school council and its executive board.
 */
describe.skipIf(!HAS_TEST_DATABASE)('public registers of deliberations, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const bodies: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    for (const [kind, name] of [
      ['teachers_board', 'Collegio dei docenti'],
      ['school_council', 'Consiglio d’istituto'],
      ['department', 'Dipartimento di lettere'],
    ] as const)
      bodies[kind] = await created(
        s.secretary.post('/bodies', { schoolYearId: s.yearId, kind, name }),
      );
  });

  afterAll(async () => {
    await h?.close();
  });

  const read = (kind: string) => s.teacher.client.get(`/bodies/${bodies[kind]}/deliberations`);

  it('opens the boards and the councils to the staff by default', async () => {
    const settings = (await s.teacher.client.get('/school/deliberation-settings')).json();
    expect(settings.publicRegisterFor).toEqual([
      'executive_board',
      'school_council',
      'teachers_board',
    ]);
    // The teacher sits on the teachers' board by right, so reads it as a member.
    expect((await read('teachers_board')).statusCode).toBe(200);
    expect((await read('school_council')).statusCode).toBe(200);
    expect(error(await read('department'))).toEqual([403, 'not_a_member']);
  });

  it('follows the choice of the presidenza, recorded in the audit log', async () => {
    const choice = {
      allMembersFor: [],
      tieRule: 'chair_prevails',
      publicRegisterFor: ['teachers_board', 'department'],
    };
    expect(error(await s.teacher.client.post('/school/deliberation-settings', choice))).toEqual([
      403,
      'role_required',
    ]);
    await created(principal.client.post('/school/deliberation-settings', choice));
    expect(error(await read('school_council'))).toEqual([403, 'not_a_member']);
    expect((await read('department')).statusCode).toBe(200);
    // The teacher sits on the teachers' board by right, so reads it as a member.
    expect((await read('teachers_board')).statusCode).toBe(200);
    // The administration reads every register whatever the choice.
    expect(
      (await s.secretary.get(`/bodies/${bodies.school_council}/deliberations`)).statusCode,
    ).toBe(200);
    const audit = await h.owner.db
      .select()
      .from(auditLog)
      .where(
        and(eq(auditLog.schoolId, s.schoolId), eq(auditLog.action, 'school.deliberation_settings')),
      )
      .orderBy(auditLog.occurredAt);
    expect(audit.at(-1)?.details).toMatchObject({
      publicRegisterFor: ['teachers_board', 'department'],
    });
  });

  it('keeps the choice when a client leaves it out', async () => {
    await created(
      principal.client.post('/school/deliberation-settings', {
        allMembersFor: [],
        tieRule: 'rejected',
      }),
    );
    const settings = (await s.teacher.client.get('/school/deliberation-settings')).json();
    expect(settings).toEqual({
      allMembersFor: [],
      tieRule: 'rejected',
      publicRegisterFor: ['department', 'teachers_board'],
      blankBallotsRule: 'not_counted',
    });
  });

  it('refuses an unknown kind of body', async () => {
    expect(
      error(
        await principal.client.post('/school/deliberation-settings', {
          allMembersFor: [],
          tieRule: 'chair_prevails',
          publicRegisterFor: ['parliament'],
        }),
      ),
    ).toEqual([400, 'validation_failed']);
  });

  it('refuses to open the register of a GLO to the whole staff', async () => {
    expect(
      error(
        await principal.client.post('/school/deliberation-settings', {
          allMembersFor: [],
          tieRule: 'chair_prevails',
          publicRegisterFor: ['glo'],
        }),
      ),
    ).toEqual([400, 'validation_failed']);
  });
});
