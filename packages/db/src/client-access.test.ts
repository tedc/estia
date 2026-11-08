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
import { apiClients, assessments, clientGrants, gradeProposals, schools } from './schema';
import { withTenant } from './tenant';

/** External tools (PRV-2): clients, grants and grade proposals stay with their school. */
describe.skipIf(!HAS_TEST_DATABASE)('external tools and grade proposals', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const client = (s: SeededSchool) => ({
    id: newId('apiClient'),
    schoolId: s.school.id,
    name: 'Verifiche',
    redirectUris: ['https://verifiche.example.it/cb'],
    scopes: ['assessments.read', 'grade_proposals.write'],
    createdBy: s.teacher.id,
  });
  const grant = (s: SeededSchool, clientId: string) => ({
    id: newId('clientGrant'),
    schoolId: s.school.id,
    clientId,
    userId: s.teacher.id,
    scopes: ['assessments.read'],
    signInMethod: 'password',
    redirectUri: 'https://verifiche.example.it/cb',
    codeHash: newId('clientGrant'),
    codeChallenge: 'x'.repeat(43),
    codeExpiresAt: new Date(Date.now() + 60_000),
  });
  const assessment = (s: SeededSchool) => ({
    id: newId('assessment'),
    schoolId: s.school.id,
    classGroupId: s.classGroup.id,
    subjectId: s.subject.id,
    teacherId: s.teacher.id,
    date: '2026-10-20',
    kind: 'written' as const,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("keeps each school's tools to itself, archived but never deleted", async () => {
    const c = client(a);
    expect(await run((tx) => tx.insert(apiClients).values(c))).toBe('no error');
    expect(
      await run((tx) => tx.insert(apiClients).values({ ...client(a), scopes: ['absences.read'] })),
    ).toMatch(/api_clients_scopes_check/);
    expect(
      await run((tx) =>
        tx.update(apiClients).set({ archivedAt: new Date() }).where(eq(apiClients.id, c.id)),
      ),
    ).toBe('no error');
    expect(await run((tx) => tx.delete(apiClients).where(eq(apiClients.id, c.id)))).toMatch(
      /permission denied/,
    );
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(apiClients));
    expect(seen).toEqual([]);
  });

  it('lets a grant point only at a tool of its own school, and never be deleted', async () => {
    const other = client(b);
    expect(
      await run(
        (tx) => tx.insert(apiClients).values(other),
        () => b,
      ),
    ).toBe('no error');
    expect(await run((tx) => tx.insert(clientGrants).values(grant(a, other.id)))).toMatch(
      /client_grants_client_fk/,
    );
    const c = client(a);
    const g = grant(a, c.id);
    await run((tx) => tx.insert(apiClients).values(c));
    expect(await run((tx) => tx.insert(clientGrants).values(g))).toBe('no error');
    // The content of the consent is not rewritten: only the exchange and the revocation.
    expect(
      await run((tx) =>
        tx
          .update(clientGrants)
          .set({ scopes: ['grade_proposals.write'] })
          .where(eq(clientGrants.id, g.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(clientGrants)
          .set({ revokedAt: new Date(), revokedBy: a.teacher.id })
          .where(eq(clientGrants.id, g.id)),
      ),
    ).toBe('no error');
    expect(await run((tx) => tx.delete(clientGrants).where(eq(clientGrants.id, g.id)))).toMatch(
      /permission denied/,
    );
  });

  it('keeps one pending proposal per student and assessment, with consistent points', async () => {
    const c = client(a);
    const g = grant(a, c.id);
    const asm = assessment(a);
    await run(async (tx) => {
      await tx.insert(apiClients).values(c);
      await tx.insert(clientGrants).values(g);
      await tx.insert(assessments).values(asm);
    });
    const proposal = (extra: Record<string, unknown> = {}) => ({
      id: newId('gradeProposal'),
      schoolId: a.school.id,
      assessmentId: asm.id,
      studentId: a.student.id,
      grantId: g.id,
      proposedBy: a.teacher.id,
      written: '7+',
      value: '7.25',
      ...extra,
    });
    expect(await run((tx) => tx.insert(gradeProposals).values(proposal()))).toBe('no error');
    expect(await run((tx) => tx.insert(gradeProposals).values(proposal()))).toMatch(
      /grade_proposals_pending_unique/,
    );
    expect(
      await run((tx) =>
        tx.insert(gradeProposals).values(proposal({ points: '30', maxPoints: '24' })),
      ),
    ).toMatch(/grade_proposals_points_check/);
    expect(
      await run((tx) =>
        tx
          .update(gradeProposals)
          .set({ written: '9' })
          .where(eq(gradeProposals.assessmentId, asm.id)),
      ),
    ).toMatch(/permission denied/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(gradeProposals),
    );
    expect(seen).toEqual([]);
  });

  it('lets the school change its choices on external tools', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ clientTokenMinutes: 60, clientKeepPoints: false })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(schools).set({ clientTokenMinutes: 5 }).where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_client_token_minutes_check/);
  });
});
