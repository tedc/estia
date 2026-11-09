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
  collegialBodies,
  pfiTutors,
  schools,
  studentPlanApprovals,
  studentPlanSignatures,
  studentPlans,
} from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('plan cycle: approvals, signatures, GLO, PFI tutors', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = a) =>
    databaseErrorOf(withTenant(dbs.app.db, school.school.id, work));
  const planId = newId('studentPlan');

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.insert(studentPlans).values({
        id: planId,
        schoolId: a.school.id,
        studentId: a.student.id,
        schoolYearId: a.year.id,
        kind: 'pfi',
        version: 1,
        sections: { bilancio_iniziale: { text: 'Bozza' } },
        authorId: a.teacher.id,
      }),
    );
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('approves a version once, annulled with a reason and never deleted', async () => {
    const approval = {
      id: newId('planApproval'),
      schoolId: a.school.id,
      planId,
      stage: 'initial' as const,
      decidedOn: '2027-01-20',
      approvedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(studentPlanApprovals).values(approval))).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(studentPlanApprovals).values({ ...approval, id: newId('planApproval') }),
      ),
    ).toMatch(/student_plan_approvals_plan_unique/);
    expect(
      await run((tx) =>
        tx
          .update(studentPlanApprovals)
          .set({ decidedOn: '2027-01-01' })
          .where(eq(studentPlanApprovals.id, approval.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx.delete(studentPlanApprovals).where(eq(studentPlanApprovals.id, approval.id)),
      ),
    ).toMatch(/permission denied/);
    const cancel = () =>
      run((tx) =>
        tx
          .update(studentPlanApprovals)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(studentPlanApprovals.id, approval.id)),
      );
    expect(await cancel()).toBe('no error');
    expect(await cancel()).toMatch(/already cancelled/);
    // Annulled, the version may be approved again.
    expect(
      await run((tx) =>
        tx.insert(studentPlanApprovals).values({ ...approval, id: newId('planApproval') }),
      ),
    ).toBe('no error');
  });

  it('takes a standing signature once per person, never changed, cancelled (HYB-6)', async () => {
    const signature = {
      id: newId('planSignature'),
      schoolId: a.school.id,
      planId,
      userId: a.teacher.id,
      kind: 'signed' as const,
    };
    expect(await run((tx) => tx.insert(studentPlanSignatures).values(signature))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .insert(studentPlanSignatures)
          .values({ ...signature, id: newId('planSignature'), kind: 'acknowledged' }),
      ),
    ).toMatch(/student_plan_signatures_standing_unique/);
    expect(
      await run((tx) =>
        tx
          .update(studentPlanSignatures)
          .set({ kind: 'acknowledged' })
          .where(eq(studentPlanSignatures.id, signature.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx.delete(studentPlanSignatures).where(eq(studentPlanSignatures.id, signature.id)),
      ),
    ).toMatch(/permission denied/);
    const cancel = () =>
      run((tx) =>
        tx
          .update(studentPlanSignatures)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(studentPlanSignatures.id, signature.id)),
      );
    expect(await cancel()).toBe('no error');
    expect(await cancel()).toMatch(/already cancelled/);
    // Cancelled, the person may sign again.
    expect(
      await run((tx) =>
        tx.insert(studentPlanSignatures).values({ ...signature, id: newId('planSignature') }),
      ),
    ).toBe('no error');
  });

  it('keeps one PFI tutor at a time', async () => {
    const tutor = {
      id: newId('pfiTutor'),
      schoolId: a.school.id,
      studentId: a.student.id,
      schoolYearId: a.year.id,
      teacherId: a.teacher.id,
      appointedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(pfiTutors).values(tutor))).toBe('no error');
    expect(
      await run((tx) => tx.insert(pfiTutors).values({ ...tutor, id: newId('pfiTutor') })),
    ).toMatch(/pfi_tutors_current_unique/);
  });

  it('gives a GLO, and only a GLO, a student', async () => {
    const body = {
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      name: 'GLO',
      createdBy: a.teacher.id,
    };
    expect(
      await run((tx) =>
        tx.insert(collegialBodies).values({ ...body, id: newId('collegialBody'), kind: 'glo' }),
      ),
    ).toMatch(/collegial_bodies_student_check/);
    expect(
      await run((tx) =>
        tx.insert(collegialBodies).values({
          ...body,
          id: newId('collegialBody'),
          kind: 'committee',
          studentId: a.student.id,
        }),
      ),
    ).toMatch(/collegial_bodies_student_check/);
    const glo = { ...body, kind: 'glo' as const, studentId: a.student.id };
    expect(
      await run((tx) => tx.insert(collegialBodies).values({ ...glo, id: newId('collegialBody') })),
    ).toBe('no error');
    expect(
      await run((tx) => tx.insert(collegialBodies).values({ ...glo, id: newId('collegialBody') })),
    ).toMatch(/collegial_bodies_student_unique/);
  });

  it('accepts only month-and-day deadlines', async () => {
    const set = (value: string) =>
      run((tx) =>
        tx.update(schools).set({ peiInitialDueOn: value }).where(eq(schools.id, a.school.id)),
      );
    expect(await set('11-15')).toBe('no error');
    expect(await set('2026-10-31')).toMatch(/schools_plan_deadlines_check/);
  });

  it('lets the school choose which approved plans are notified to who signs (PLAN-4)', async () => {
    const [school] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select({ kinds: schools.planSignNoticeKinds }).from(schools),
    );
    expect(school?.kinds).toEqual(['pei', 'pdp', 'pfi', 'pfp']);
    const choose = (planSignNoticeKinds: ('pei' | 'pdp' | 'pfi')[]) =>
      run((tx) =>
        tx.update(schools).set({ planSignNoticeKinds }).where(eq(schools.id, a.school.id)),
      );
    expect(await choose(['pdp'])).toBe('no error');
    expect(await choose([])).toBe('no error');
    expect(await choose(['pei', 'pdp', 'pfi'])).toBe('no error');
  });

  it('keeps another school out', async () => {
    expect(
      await run(
        (tx) =>
          tx.insert(pfiTutors).values({
            id: newId('pfiTutor'),
            schoolId: b.school.id,
            studentId: a.student.id,
            schoolYearId: b.year.id,
            teacherId: b.teacher.id,
            appointedBy: b.teacher.id,
          }),
        b,
      ),
    ).toMatch(/pfi_tutors_student_fk|violates/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(studentPlanApprovals),
    );
    expect(seen).toHaveLength(0);
    const signatures = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(studentPlanSignatures),
    );
    expect(signatures).toHaveLength(0);
  });
});
