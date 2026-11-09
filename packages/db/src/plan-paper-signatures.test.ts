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
import { schools, studentPlanPaperSignatures, studentPlans } from './schema';
import { withTenant } from './tenant';

/** PEI, PDP, PFI and PFP signed on paper (HYB-6): the office records the signed sheet. */
describe.skipIf(!HAS_TEST_DATABASE)('student plans signed on paper', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  let versions = 0;
  const planOf = async (school: SeededSchool) => {
    const id = newId('studentPlan');
    versions += 1;
    await dbs.owner.insert(studentPlans).values({
      id,
      schoolId: school.school.id,
      studentId: school.student.id,
      schoolYearId: school.year.id,
      kind: 'pei',
      version: versions,
      sections: {},
      authorId: school.teacher.id,
    });
    return id;
  };
  const record = (school: SeededSchool, planId: string, signer: 'guardian' | 'self') => ({
    id: newId('planPaperSignature'),
    schoolId: school.school.id,
    planId,
    signerRole: signer,
    signerUserId: signer === 'guardian' ? school.teacher.id : null,
    kind: 'signed' as const,
    signedOn: '2026-10-22',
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

  it('keeps one standing record per version and signer, cancelled and never deleted', async () => {
    const planId = await planOf(a);
    const first = record(a, planId, 'guardian');
    expect(await run((tx) => tx.insert(studentPlanPaperSignatures).values(first))).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(studentPlanPaperSignatures).values(record(a, planId, 'guardian')),
      ),
    ).toMatch(/student_plan_paper_signatures_standing_unique/);
    // Another signer of the same version: the student, without an account.
    expect(
      await run((tx) => tx.insert(studentPlanPaperSignatures).values(record(a, planId, 'self'))),
    ).toBe('no error');
    expect(
      await run((tx) => tx.insert(studentPlanPaperSignatures).values(record(a, planId, 'self'))),
    ).toMatch(/student_plan_paper_signatures_standing_unique/);
    expect(
      await run((tx) =>
        tx
          .update(studentPlanPaperSignatures)
          .set({ signedOn: '2026-10-01' })
          .where(eq(studentPlanPaperSignatures.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    const cancel = () =>
      run((tx) =>
        tx
          .update(studentPlanPaperSignatures)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(studentPlanPaperSignatures.id, first.id)),
      );
    expect(await cancel()).toBe('no error');
    expect(await cancel()).toMatch(/already cancelled/);
    expect(
      await run((tx) =>
        tx.delete(studentPlanPaperSignatures).where(eq(studentPlanPaperSignatures.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx.insert(studentPlanPaperSignatures).values(record(a, planId, 'guardian')),
      ),
    ).toBe('no error');
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(studentPlanPaperSignatures),
    );
    expect(seen).toEqual([]);
  });

  it('names a user for a guardian, none for the student', async () => {
    const planId = await planOf(a);
    expect(
      await run((tx) =>
        tx
          .insert(studentPlanPaperSignatures)
          .values({ ...record(a, planId, 'guardian'), signerUserId: null }),
      ),
    ).toMatch(/student_plan_paper_signatures_signer_check/);
    expect(
      await run((tx) =>
        tx
          .insert(studentPlanPaperSignatures)
          .values({ ...record(a, planId, 'self'), signerUserId: a.teacher.id }),
      ),
    ).toMatch(/student_plan_paper_signatures_signer_check/);
  });

  it("refuses a record on another school's plan", async () => {
    const other = await planOf(b);
    expect(
      await run((tx) => tx.insert(studentPlanPaperSignatures).values(record(a, other, 'self'))),
    ).toMatch(/student_plan_paper_signatures_plan_fk/);
  });

  it('lets the presidenza choose paper, register or both for each plan', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            planSignaturePei: 'paper',
            planSignaturePdp: 'register',
            planSignaturePfi: 'both',
            planSignaturePfp: 'paper',
            planSignatureQuorum: 'all',
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
