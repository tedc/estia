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
 * CONF-4: who may publish to the school, a plesso, a class and named people is the school's
 * choice. The default is the rule before 8/11; the presidenza changes it and the change is audited.
 */
describe.skipIf(!HAS_TEST_DATABASE)('who may publish communications, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let campusId: string;
  let otherCampusId: string;

  const toClass = (title: string) => ({
    title,
    body: 'Testo',
    audience: { scope: 'class', classGroupId: s.classId, include: ['guardians'] },
  });
  const toCampus = (id: string) => ({
    title: 'Al plesso',
    body: 'Testo',
    audience: { scope: 'campus', campusId: id, include: ['teachers'] },
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    // Prof. Bianchi also teaches in 4ª B, whose coordinator is Prof. Rossi.
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    await created(
      s.secretary.post(`/classes/${s.classId}/coordinator`, { teacherId: s.teacher.userId }),
    );
    // A plesso with a class taught by Prof. Bianchi, headed by Prof. Rossi; another plesso.
    campusId = await created(s.secretary.post('/campuses', { name: 'Plesso di via Roma' }));
    otherCampusId = await created(s.secretary.post('/campuses', { name: 'Plesso di via Po' }));
    for (const [id, section] of [
      [campusId, 'C'],
      [otherCampusId, 'D'],
    ] as const) {
      const classId = await created(
        s.secretary.post('/classes', { schoolYearId: s.yearId, level: 3, section, campusId: id }),
      );
      await created(
        s.secretary.post('/teachings', {
          schoolYearId: s.yearId,
          teacherId: s.otherTeacher.userId,
          classGroupId: classId,
          subjectId: s.subjectId,
        }),
      );
    }
    await created(
      principal.client.post('/staff-assignments', {
        schoolYearId: s.yearId,
        userId: s.teacher.userId,
        kind: 'site_head',
        title: 'Referente del plesso di via Roma',
        campusId,
        startsOn: '2026-09-01',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts from the rule before 8/11', async () => {
    expect((await s.teacher.client.get('/school/communication-settings')).json()).toEqual({
      school: 'admin',
      campus: 'admin',
      class: 'class_teachers',
      people: 'staff',
      // Circulars between paper and register (HYB-3): both, until the school chooses.
      circularAcknowledgement: 'both',
      circularAdhesion: 'both',
    });
    expect(error(await s.teacher.client.post('/communications', toCampus(campusId)))).toEqual([
      403,
      'admin_required',
    ]);
    expect(
      (await s.otherTeacher.client.post('/communications', toClass('Da un docente'))).statusCode,
    ).toBe(201);
  });

  it('is changed only by the presidenza, with valid values, and audited', async () => {
    const policy = { school: 'admin', campus: 'site_head', class: 'coordinator', people: 'staff' };
    expect(error(await s.teacher.client.post('/school/communication-settings', policy))).toEqual([
      403,
      expect.any(String),
    ]);
    expect(
      (
        await principal.client.post('/school/communication-settings', {
          ...policy,
          class: 'everyone',
        })
      ).statusCode,
    ).toBe(400);
    expect((await principal.client.post('/school/communication-settings', policy)).statusCode).toBe(
      201,
    );
    // A client that leaves out the choices on paper (HYB-3) keeps them as they are.
    expect((await s.teacher.client.get('/school/communication-settings')).json()).toEqual({
      ...policy,
      circularAcknowledgement: 'both',
      circularAdhesion: 'both',
    });
    const audit = await h.owner.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, 'school.communication_settings'),
          eq(auditLog.targetId, s.schoolId),
        ),
      );
    expect(audit.map((r) => r.details)).toEqual([{ ...policy, signInMethod: 'password' }]);
  });

  it('lets the head of a plesso write to it, not to another', async () => {
    expect((await s.teacher.client.post('/communications', toCampus(campusId))).statusCode).toBe(
      201,
    );
    expect(error(await s.teacher.client.post('/communications', toCampus(otherCampusId)))).toEqual([
      403,
      'site_head_required',
    ]);
    expect(error(await s.otherTeacher.client.post('/communications', toCampus(campusId)))).toEqual([
      403,
      'site_head_required',
    ]);
  });

  it('reserves the class to its coordinator, the administration always may', async () => {
    expect(
      (await s.teacher.client.post('/communications', toClass('Dal coordinatore'))).statusCode,
    ).toBe(201);
    expect(
      error(await s.otherTeacher.client.post('/communications', toClass('Da un docente'))),
    ).toEqual([403, 'class_coordinator_required']);
    expect(
      (await s.secretary.post('/communications', toClass('Dalla segreteria'))).statusCode,
    ).toBe(201);
  });

  it('can keep named people to the administration, never open to families', async () => {
    await created(
      principal.client.post('/school/communication-settings', {
        school: 'admin',
        campus: 'admin',
        class: 'admin',
        people: 'admin',
      }),
    );
    const toPeople = {
      title: 'Colloquio',
      body: 'Testo',
      audience: { scope: 'people', userIds: [s.parent.userId] },
    };
    expect(error(await s.teacher.client.post('/communications', toPeople))).toEqual([
      403,
      'admin_required',
    ]);
    expect(error(await s.teacher.client.post('/communications', toClass('Dal docente')))).toEqual([
      403,
      'admin_required',
    ]);
    expect(error(await s.parent.client.post('/communications', toPeople))[0]).toBe(403);
  });
});
