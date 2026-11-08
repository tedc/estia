import { auditLog } from '@registro/db';
import { eq } from 'drizzle-orm';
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

/** Several guardians, one excluded by a court; a student of age; pickup delegations. */
describe.skipIf(!HAS_TEST_DATABASE)('families and guardianship, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let father: { userId: string; client: Client };
  let principal: { userId: string; client: Client };
  let adultParent: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    father = await addMember(s, 'guardian', 'Papà Verdi');
    ids.fatherGuardianship = await created(
      s.secretary.post('/guardianships', {
        studentId: s.studentId,
        userId: father.userId,
        relationship: 'father',
      }),
    );
    // Of age since 1 January 2026.
    ids.adult = await created(
      s.secretary.post('/students', {
        givenName: 'Marco',
        familyName: 'Neri',
        birthDate: '2008-01-01',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.adult,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
    adultParent = await addMember(s, 'guardian', 'Mamma Neri');
    await created(
      s.secretary.post('/guardianships', {
        studentId: ids.adult,
        userId: adultParent.userId,
        relationship: 'mother',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lists several guardians and computes when the student comes of age', async () => {
    const list = (await s.teacher.client.get(`/students/${s.studentId}/guardians`)).json();
    expect(list.adulthoodDate).toBe('2028-03-14');
    expect(list.isAdult).toBe(false);
    expect(list.guardians.map((g: { displayName: string }) => g.displayName)).toEqual([
      'Mamma Verdi',
      'Papà Verdi',
    ]);
    expect(error(await s.parent.client.get(`/students/${s.studentId}/guardians`))).toEqual([
      403,
      'not_your_student',
    ]);
  });

  it('hides a guardian excluded by a court, who sees nothing', async () => {
    expect((await father.client.get(`/students/${s.studentId}/overview`)).statusCode).toBe(200);
    expect(
      error(
        await s.teacher.client.post(`/guardianships/${ids.fatherGuardianship}/deny-access`, {
          reason: 'Decreto del tribunale',
        }),
      ),
    ).toEqual([403, 'role_required']);
    await created(
      s.secretary.post(`/guardianships/${ids.fatherGuardianship}/deny-access`, {
        reason: 'Decreto del tribunale',
      }),
    );
    expect(error(await father.client.get(`/students/${s.studentId}/overview`))).toEqual([
      403,
      'not_your_student',
    ]);
    expect((await father.client.get('/me/students')).json()).toEqual([]);
    const forTeacher = (await s.teacher.client.get(`/students/${s.studentId}/guardians`)).json();
    expect(forTeacher.guardians).toHaveLength(1);
    const forAdmin = (await s.secretary.get(`/students/${s.studentId}/guardians`)).json();
    expect(forAdmin.guardians[1]).toMatchObject({
      accessDenied: true,
      accessDeniedReason: 'Decreto del tribunale',
    });
    const notice = (
      await s.teacher.client.post('/communications', {
        title: 'Uscita al museo',
        body: 'Giovedì visita agli Uffizi.',
        audience: { scope: 'class', classGroupId: s.classId, include: ['guardians'] },
      })
    ).json();
    // Mamma Verdi and Mamma Neri: not the excluded father.
    expect(notice.recipientCount).toBe(2);
    const circular = (
      await s.secretary.post('/communications', {
        title: 'Assemblea dei genitori',
        body: 'Convocazione.',
        audience: { scope: 'school', roles: ['guardian'] },
      })
    ).json();
    expect(circular.recipientCount).toBe(2);
  });

  it('lets a student of age justify and the school decide what the guardians see', async () => {
    const absence = await created(
      s.teacher.client.post('/attendance-events', {
        studentId: ids.adult,
        date: '2026-10-21',
        kind: 'absence',
      }),
    );
    expect(
      error(
        await adultParent.client.post('/justifications', {
          attendanceEventId: absence,
          reason: 'febbre',
        }),
      ),
    ).toEqual([403, 'may_not_justify']);
    expect((await adultParent.client.get(`/students/${ids.adult}/overview`)).statusCode).toBe(200);
    // The family app says why: of age, and the parent may not justify.
    expect((await adultParent.client.get('/me/students')).json()).toEqual([
      expect.objectContaining({
        id: ids.adult,
        className: '4ª B',
        isAdult: true,
        mayJustify: false,
      }),
    ]);
    expect((await s.parent.client.get('/me/students')).json()).toEqual([
      expect.objectContaining({
        id: s.studentId,
        className: '4ª B',
        isAdult: false,
        mayJustify: true,
      }),
    ]);
    expect(
      error(
        await s.secretary.post('/school/guardian-settings', {
          adultGuardianAccess: 'none',
          adultGuardiansCanJustify: false,
        }),
      ),
    ).toEqual([403, 'role_required']);
    await created(
      principal.client.post('/school/guardian-settings', {
        adultGuardianAccess: 'communications_only',
        adultGuardiansCanJustify: true,
      }),
    );
    // In force, for the staff (WEBAPI-18).
    expect((await s.secretary.get('/school/guardian-settings')).json()).toEqual({
      adultGuardianAccess: 'communications_only',
      adultGuardiansCanJustify: true,
      // Left out above: stays as it was, students of age choose (FAM-1).
      adultStudentsChoose: true,
    });
    expect(error(await s.parent.client.get('/school/guardian-settings'))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await adultParent.client.get(`/students/${ids.adult}/overview`))).toEqual([
      403,
      'not_your_student',
    ]);
    // Without access to the record, the student is not in the parent's list either.
    expect((await adultParent.client.get('/me/students')).json()).toEqual([]);
  });

  it('keeps pickup delegations for minors, granted by a guardian', async () => {
    const delegation = {
      delegateName: 'Nonna Rossi',
      identityDocument: 'Carta d’identità CA00000AA',
      validFrom: '2026-10-21',
      validTo: '2027-06-10',
    };
    expect(
      error(await father.client.post(`/students/${s.studentId}/pickup-delegations`, delegation)),
    ).toEqual([403, 'may_not_delegate']);
    expect(
      error(await adultParent.client.post(`/students/${ids.adult}/pickup-delegations`, delegation)),
    ).toEqual([403, 'may_not_delegate']);
    const id = await created(
      s.parent.client.post(`/students/${s.studentId}/pickup-delegations`, delegation),
    );
    const today = (
      await s.teacher.client.get(`/students/${s.studentId}/pickup-delegations?on=2026-11-02`)
    ).json();
    expect(today).toMatchObject([{ id, delegateName: 'Nonna Rossi' }]);
    await created(s.parent.client.post(`/pickup-delegations/${id}/cancel`, { reason: 'revocata' }));
    expect(
      (
        await s.teacher.client.get(`/students/${s.studentId}/pickup-delegations?on=2026-11-02`)
      ).json(),
    ).toEqual([]);
  });

  it('drops the delegations of a guardian the court excludes, and all of them at 18', async () => {
    const tutor = await addMember(s, 'guardian', 'Tutrice Galli');
    const guardianship = await created(
      s.secretary.post('/guardianships', {
        studentId: s.studentId,
        userId: tutor.userId,
        relationship: 'legal_guardian',
      }),
    );
    const delegation = {
      delegateName: 'Zio Galli',
      identityDocument: 'Patente U1000000',
      validFrom: '2026-10-21',
    };
    const byTutor = await created(
      tutor.client.post(`/students/${s.studentId}/pickup-delegations`, delegation),
    );
    const byMother = await created(
      s.parent.client.post(`/students/${s.studentId}/pickup-delegations`, {
        ...delegation,
        delegateName: 'Nonno Verdi',
      }),
    );
    const standing = async (on: string) =>
      (await s.teacher.client.get(`/students/${s.studentId}/pickup-delegations?on=${on}`))
        .json()
        .map((d: { id: string }) => d.id);
    expect(await standing('2026-11-02')).toEqual([byTutor, byMother]);
    await created(
      s.secretary.post(`/guardianships/${guardianship}/deny-access`, {
        reason: 'Provvedimento del tribunale',
      }),
    );
    expect(await standing('2026-11-02')).toEqual([byMother]);
    // Born on 14 March 2010: from 14 March 2028 she leaves on her own.
    expect(await standing('2028-03-20')).toEqual([]);
  });

  it('records the delegation used at an early exit, never the document in the log', async () => {
    const exitDay = '2026-11-03';
    const nonna = await created(
      s.parent.client.post(`/students/${s.studentId}/pickup-delegations`, {
        delegateName: 'Nonna Bianchi',
        identityDocument: 'Carta d’identità CA99999ZZ',
        validFrom: '2026-10-21',
        validTo: '2027-06-10',
      }),
    );
    const exit = (studentId: string, pickupDelegationId: string, date = exitDay) =>
      s.teacher.client.post('/attendance-events', {
        studentId,
        date,
        kind: 'early_exit',
        slot: 5,
        minutes: 60,
        pickupDelegationId,
      });
    // Another student's delegation, or one used out of its dates: refused.
    expect(error(await exit(ids.adult as string, nonna))).toEqual([422, 'delegation_not_valid']);
    expect(error(await exit(s.studentId, nonna, '2027-09-01'))).toEqual([
      422,
      'delegation_not_valid',
    ]);
    const event = await created(exit(s.studentId, nonna));
    const [row] = await h.owner.db.select().from(auditLog).where(eq(auditLog.targetId, event));
    expect(row?.details).toMatchObject({ pickupDelegationId: nonna });
    expect(JSON.stringify(row?.details)).not.toContain('CA99999ZZ');
    expect(JSON.stringify(row?.details)).not.toContain('Nonna');
  });

  // TEST-1: who must be refused.
  it('refuses restoring access to teachers, and the delegations to other or excluded guardians', async () => {
    const stranger = await addMember(s, 'guardian', 'Genitore Estraneo');
    expect(
      error(
        await s.teacher.client.post(`/guardianships/${ids.fatherGuardianship}/restore-access`, {
          reason: 'Errore',
        }),
      ),
    ).toEqual([403, 'role_required']);
    const list = `/students/${s.studentId}/pickup-delegations`;
    expect(error(await stranger.client.get(list))).toEqual([403, 'not_your_student']);
    // The father was excluded by the court earlier in this suite.
    expect(error(await father.client.get(list))).toEqual([403, 'not_your_student']);
    const delegation = await created(
      s.parent.client.post(list, {
        delegateName: 'Zia Rossi',
        identityDocument: 'Carta d’identità CA11111BB',
        validFrom: '2026-10-21',
        validTo: '2027-06-10',
      }),
    );
    expect(
      error(
        await stranger.client.post(`/pickup-delegations/${delegation}/cancel`, {
          reason: 'revocata',
        }),
      ),
    ).toEqual([403, 'may_not_delegate']);
  });
});
