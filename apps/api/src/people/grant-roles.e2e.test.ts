import { auditLog } from '@registro/db';
import { newId } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  as,
  HAS_TEST_DATABASE,
  type Harness,
  passwordSession,
  startHarness,
} from '../../test/harness';
import {
  addMember,
  type Client,
  choosePassword,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';
import { todayInItaly } from '../common/access';

/** The leadership of the school is named by the principal, not by the offices. */
describe.skipIf(!HAS_TEST_DATABASE)('granting roles, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const member = (role: string) => ({
    email: `${newId('user')}@example.test`,
    displayName: 'Persona di prova',
    role,
  });
  const PASSWORD = 'una-password-lunga-abbastanza';

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('refuses the secretariat naming a vice-principal or a principal', async () => {
    expect(error(await s.secretary.post('/members', member('vice_principal')))).toEqual([
      403,
      'principal_required',
    ]);
    expect(error(await s.secretary.post('/members', member('dsga')))).toEqual([
      403,
      'principal_required',
    ]);
    expect(error(await principal.client.post('/members', member('principal')))).toEqual([
      403,
      'principal_required',
    ]);
    expect((await s.secretary.post('/members', member('teacher'))).statusCode).toBe(201);
    expect((await principal.client.post('/members', member('dsga'))).statusCode).toBe(201);
  });

  it('refuses an office widening its own powers or giving what it does not hold', async () => {
    const office = member('admin_assistant_students');
    const added = await principal.client.post('/members', office);
    expect(added.statusCode).toBe(201);
    await choosePassword(h, added.json().userId, PASSWORD);
    const officeClient = as(h, await passwordSession(h, office.email, PASSWORD), s.schoolId);
    // The students office making itself the personnel office, or a secretary.
    for (const role of ['secretary', 'admin_assistant_staff', 'inclusion_referent'])
      expect(error(await officeClient.post('/members', { ...office, role }))).toEqual([
        403,
        'principal_required',
      ]);
    expect(error(await officeClient.post('/members', member('secretary')))).toEqual([
      403,
      'principal_required',
    ]);
    // Teachers it does enrol, but never itself.
    expect((await officeClient.post('/members', member('teacher'))).statusCode).toBe(201);
    expect(error(await officeClient.post('/members', { ...office, role: 'teacher' }))).toEqual([
      403,
      'not_for_yourself',
    ]);
    expect((await principal.client.post('/members', member('inclusion_referent'))).statusCode).toBe(
      201,
    );
  });

  it('hands the school over from the outgoing principal to the new one, on record', async () => {
    const handover = {
      email: 'nuova.dirigente@example.test',
      displayName: 'Nuova Dirigente',
      from: todayInItaly(),
      decree: 'Decreto USR n. 123 del 2026',
    };
    expect(error(await s.secretary.post('/school/principal-handover', handover))).toEqual([
      403,
      'principal_required',
    ]);
    expect(
      error(
        await principal.client.post('/school/principal-handover', {
          ...handover,
          from: '2020-01-01',
        }),
      ),
    ).toEqual([400, 'handover_in_past']);
    const done = await principal.client.post('/school/principal-handover', handover);
    expect(done.statusCode).toBe(201);
    // From today the outgoing principal no longer acts as principal here.
    expect(error(await principal.client.get('/me/school'))).toEqual([403, 'not_a_member']);
    const [row] = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'principal.handover'), eq(auditLog.schoolId, s.schoolId)));
    expect(row?.details).toMatchObject({
      from: principal.userId,
      to: done.json().userId,
      decree: 'Decreto USR n. 123 del 2026',
    });
    const members = (await s.secretary.get('/members')).json();
    expect(
      members
        .filter((m: { role: string }) => m.role === 'principal')
        .map((m: { displayName: string }) => m.displayName),
    ).toContain('Nuova Dirigente');
  });

  it('lets the register administration grant the other staff roles, not a teacher', async () => {
    const created = await s.secretary.post('/members', member('technical_assistant'));
    expect(created.statusCode).toBe(201);
    expect(error(await s.teacher.client.post('/members', member('school_assistant')))).toEqual([
      403,
      'role_required',
    ]);
  });

  it('lists the personnel without families and students', async () => {
    const student = await addMember(s, 'student', 'Studente di prova');
    const staff = (await s.secretary.get('/staff-members')).json();
    const roles = new Set(staff.map((m: { role: string }) => m.role));
    expect(roles.has('teacher')).toBe(true);
    expect(roles.has('technical_assistant')).toBe(true);
    expect(roles.has('guardian')).toBe(false);
    expect(staff.some((m: { userId: string }) => m.userId === student.userId)).toBe(false);
    expect(error(await s.parent.client.get('/staff-members'))).toEqual([403, 'role_required']);
  });
});
