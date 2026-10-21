import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
import { addMember, error, type SchoolFixture, setUpSchool } from '../../test/school';

// TASK RUO-2: togli lo skip e fallo passare.
// The personnel area lists the personnel only: proposed `GET /staff-members`, one row per person
// with every staff role they hold (the roles with the `staff.member` capability), never
// guardians or students; read by who handles personnel matters (`staff.admin`). `GET /members`
// stays as it is.
// Permission tests that must stay green: apps/api/src/people/grant-roles.e2e.test.ts,
// apps/api/src/me/staff-roles.e2e.test.ts (`role_required`).
describe.skip('the list of the personnel only (RUO-2)', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    await addMember(s, 'school_assistant', 'Collaboratore Gallo');
    await addMember(s, 'dsga', 'DSGA Ferri');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lists teachers and ATA without families and students', async () => {
    const response = await s.secretary.get('/staff-members');
    expect(response.statusCode).toBe(200);
    const names = response.json().map((m: { displayName: string }) => m.displayName);
    expect(names).toEqual(
      expect.arrayContaining(['Prof. Rossi', 'Prof. Bianchi', 'Collaboratore Gallo', 'DSGA Ferri']),
    );
    expect(names).not.toContain('Mamma Verdi');
    for (const member of response.json())
      expect(member.roles.every((r: string) => r !== 'guardian' && r !== 'student')).toBe(true);
    // One row per person, with all their staff roles.
    expect(new Set(names).size).toBe(names.length);
  });

  it('is for who handles personnel matters', async () => {
    expect(error(await s.teacher.client.get('/staff-members'))).toEqual([403, 'role_required']);
    expect(error(await s.parent.client.get('/staff-members'))).toEqual([403, 'role_required']);
  });
});
