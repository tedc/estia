import { newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  as,
  HAS_TEST_DATABASE,
  type Harness,
  passwordSession,
  startHarness,
} from '../../test/harness';
import { addMember, type Client, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** The leadership of the school is named by the principal, not by the offices. */
describe.skipIf(!HAS_TEST_DATABASE)('granting roles, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const member = (role: string) => ({
    email: `${newId('user')}@example.test`,
    displayName: 'Persona di prova',
    role,
    password: 'una-password-lunga-abbastanza',
  });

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
    expect((await principal.client.post('/members', office)).statusCode).toBe(201);
    const officeClient = as(h, await passwordSession(h, office.email, office.password), s.schoolId);
    // The students office making itself the personnel office, or a secretary.
    for (const role of ['secretary', 'admin_assistant_staff', 'inclusion_referent'])
      expect(
        error(await officeClient.post('/members', { ...office, role, password: office.password })),
      ).toEqual([403, 'principal_required']);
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
});
