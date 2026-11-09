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
  bodyMembers,
  collegialBodies,
  schools,
  studentPlanSignatures,
  studentPlans,
} from './schema';
import { withTenant } from './tenant';

/**
 * PLAN-5: the signature of the student of age (`role`), the qualification of the GLO members
 * without an account, the school's choice on who signs for a student of age.
 */
describe.skipIf(!HAS_TEST_DATABASE)('signature of the adult student, GLO members', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = a) =>
    databaseErrorOf(withTenant(dbs.app.db, school.school.id, work));
  const planId = newId('studentPlan');
  const gloId = newId('collegialBody');

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    await withTenant(dbs.app.db, a.school.id, async (tx) => {
      await tx.insert(studentPlans).values({
        id: planId,
        schoolId: a.school.id,
        studentId: a.student.id,
        schoolYearId: a.year.id,
        kind: 'pei',
        version: 1,
        sections: { quadro_informativo: { text: 'Bozza' } },
        authorId: a.teacher.id,
      });
      await tx.insert(collegialBodies).values({
        id: gloId,
        schoolId: a.school.id,
        schoolYearId: a.year.id,
        kind: 'glo',
        name: 'GLO',
        studentId: a.student.id,
        createdBy: a.teacher.id,
      });
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('signs on behalf of a guardian unless told, of the student, of nobody else', async () => {
    const id = newId('planSignature');
    expect(
      await run((tx) =>
        tx.insert(studentPlanSignatures).values({
          id,
          schoolId: a.school.id,
          planId,
          userId: a.teacher.id,
          kind: 'signed',
        }),
      ),
    ).toBe('no error');
    const [row] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select().from(studentPlanSignatures).where(eq(studentPlanSignatures.id, id)),
    );
    expect(row?.role).toBe('guardian');
    expect(
      await run((tx) =>
        tx
          .update(studentPlanSignatures)
          .set({ role: 'self' })
          .where(eq(studentPlanSignatures.id, id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx.insert(studentPlanSignatures).values({
          id: newId('planSignature'),
          schoolId: a.school.id,
          planId,
          userId: a.student.id,
          kind: 'signed',
          role: 'teacher',
        }),
      ),
    ).toMatch(/student_plan_signatures_role_check|violates/);
  });

  it('keeps a member without an account with a name and a qualification', async () => {
    const member = {
      schoolId: a.school.id,
      bodyId: gloId,
      displayName: 'Dott.ssa Neri',
      role: 'member' as const,
      startsOn: '2026-09-01',
    };
    expect(
      await run((tx) =>
        tx
          .insert(bodyMembers)
          .values({ ...member, id: newId('bodyMember'), qualification: 'Specialista ASL' }),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(bodyMembers).values({ ...member, id: newId('bodyMember'), qualification: ' ' }),
      ),
    ).toMatch(/body_members_qualification_check/);
  });

  it('lets the school choose who signs for a student of age', async () => {
    const [school] = await withTenant(dbs.app.db, a.school.id, (tx) => tx.select().from(schools));
    expect(school?.adultPlanSigners).toBe('student_and_guardians');
    expect(
      await run((tx) =>
        tx.update(schools).set({ adultPlanSigners: 'student' }).where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });

  it('keeps another school out', async () => {
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(studentPlanSignatures),
    );
    expect(seen).toHaveLength(0);
    const members = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(bodyMembers),
    );
    expect(members).toHaveLength(0);
  });
});
