import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import {
  attendanceEvents,
  earlyExitRequests,
  pickupDelegations,
  schools,
  standingPermissionRequests,
} from './schema';
import { withTenant } from './tenant';

/**
 * Three acts of the family between paper and register (HYB-5): the requests of standing
 * permissions and early exits, the paper form of a pickup delegation, the school's choice.
 */
describe.skipIf(!HAS_TEST_DATABASE)('requests and delegations of the family', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const permissionRequest = (school: SeededSchool, studentId = school.student.id) => ({
    id: newId('standingPermissionRequest'),
    schoolId: school.school.id,
    studentId,
    kind: 'early_exit' as const,
    weekdays: [1, 3],
    clockTime: '12:30',
    startsOn: '2026-11-09',
    endsOn: '2027-06-10',
    reason: 'Trasporto scolastico',
    requestedBy: school.teacher.id,
    recordedBy: school.teacher.id,
  });
  const exitRequest = (school: SeededSchool, studentId = school.student.id) => ({
    id: newId('earlyExitRequest'),
    schoolId: school.school.id,
    studentId,
    date: '2026-11-09',
    clockTime: '11:00',
    requestedBy: school.teacher.id,
    recordedBy: school.teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('decides a standing permission request, never rewrites what was asked, never deletes', async () => {
    const request = permissionRequest(a);
    expect(await run((tx) => tx.insert(standingPermissionRequests).values(request))).toBe(
      'no error',
    );
    expect(
      await run((tx) =>
        tx
          .update(standingPermissionRequests)
          .set({ clockTime: '13:00' })
          .where(eq(standingPermissionRequests.id, request.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(standingPermissionRequests)
          .set({
            decision: 'refused',
            decidedBy: a.teacher.id,
            decidedAt: new Date(),
            decisionNote: 'Orario non compatibile',
          })
          .where(eq(standingPermissionRequests.id, request.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(standingPermissionRequests)
          .set({ decision: 'granted', decidedBy: a.teacher.id, decidedAt: new Date() })
          .where(eq(standingPermissionRequests.id, request.id)),
      ),
    ).toMatch(/already decided/);
    expect(
      await run((tx) =>
        tx.delete(standingPermissionRequests).where(eq(standingPermissionRequests.id, request.id)),
      ),
    ).toMatch(/permission denied/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(standingPermissionRequests),
    );
    expect(seen).toEqual([]);
  });

  it("refuses a request about another school's student, and a half decision", async () => {
    expect(
      await run((tx) =>
        tx.insert(standingPermissionRequests).values(permissionRequest(a, b.student.id)),
      ),
    ).toMatch(/standing_permission_requests_student_fk/);
    expect(
      await run((tx) =>
        tx.insert(earlyExitRequests).values({ ...exitRequest(a), decision: 'granted' }),
      ),
    ).toMatch(/early_exit_requests_decision_check/);
  });

  it('cites the request in at most one standing early exit, of that school only', async () => {
    const request = exitRequest(a);
    expect(await run((tx) => tx.insert(earlyExitRequests).values(request))).toBe('no error');
    const exit = () => ({
      id: newId('absence'),
      schoolId: a.school.id,
      studentId: a.student.id,
      date: request.date,
      kind: 'early_exit' as const,
      minutes: 120,
      clockTime: request.clockTime,
      authorisation: 'guardian_request' as const,
      authorisedBy: a.teacher.id,
      earlyExitRequestId: request.id,
      recordedBy: a.teacher.id,
    });
    expect(await run((tx) => tx.insert(attendanceEvents).values(exit()))).toBe('no error');
    expect(await run((tx) => tx.insert(attendanceEvents).values(exit()))).toMatch(
      /attendance_events_exit_request_idx/,
    );
    expect(
      await run((tx) =>
        tx.insert(attendanceEvents).values({
          ...exit(),
          kind: 'late_entry',
          authorisation: 'teacher',
        }),
      ),
    ).toMatch(/attendance_events_exit_request_check/);
    const other = exitRequest(b);
    await dbs.owner.insert(earlyExitRequests).values(other);
    expect(
      await run((tx) =>
        tx.insert(attendanceEvents).values({ ...exit(), earlyExitRequestId: other.id }),
      ),
    ).toMatch(/attendance_events_exit_request_fk/);
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) =>
        tx.select().from(earlyExitRequests).where(eq(earlyExitRequests.id, request.id)),
      ),
    ).toEqual([]);
  });

  it('keeps who signed a paper delegation, both or neither', async () => {
    const delegation = {
      id: newId('pickupDelegation'),
      schoolId: a.school.id,
      studentId: a.student.id,
      delegateName: 'Zia Inventata',
      identityDocument: 'CI AB1234567',
      validFrom: '2026-11-09',
      grantedBy: a.teacher.id,
    };
    expect(
      await run((tx) =>
        tx.insert(pickupDelegations).values({ ...delegation, signedBy: a.teacher.id }),
      ),
    ).toMatch(/pickup_delegations_paper_check/);
    expect(
      await run((tx) =>
        tx
          .insert(pickupDelegations)
          .values({ ...delegation, signedBy: a.teacher.id, signedOn: '2026-11-08' }),
      ),
    ).toBe('no error');
  });

  it('lets the presidenza choose paper, register or both for each act', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            pickupDelegationChannel: 'paper',
            standingPermissionChannel: 'register',
            earlyExitChannel: 'both',
            earlyExitDeciders: 'presidenza',
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
