import { newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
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
});
