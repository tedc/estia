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
import { supportCourses, supportEnrollments } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('recovery and enrichment courses', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
  const course = (
    school: SeededSchool,
    overrides: Partial<typeof supportCourses.$inferInsert> = {},
  ) => ({
    id: newId('supportCourse'),
    schoolId: school.school.id,
    schoolYearId: school.year.id,
    kind: 'recovery_course' as const,
    subjectId: school.subject.id,
    title: 'Recupero di storia dell’arte',
    teacherId: school.teacher.id,
    startsOn: '2027-06-20',
    endsOn: '2027-07-10',
    createdBy: school.teacher.id,
    ...overrides,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('wants a subject for a recovery course and keeps the outcome once', async () => {
    expect(
      await run((tx) => tx.insert(supportCourses).values(course(a, { subjectId: null }))),
    ).toMatch(/support_courses_subject_check/);
    const valid = course(a);
    await run((tx) => tx.insert(supportCourses).values(valid));
    const enrollment = {
      id: newId('supportEnrollment'),
      schoolId: a.school.id,
      courseId: valid.id,
      studentId: a.student.id,
      enrolledBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(supportEnrollments).values(enrollment))).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(supportEnrollments).values({ ...enrollment, id: newId('supportEnrollment') }),
      ),
    ).toMatch(/support_enrollments_unique/);
    const record = () =>
      run((tx) =>
        tx
          .update(supportEnrollments)
          .set({ outcome: 'recovered', outcomeBy: a.teacher.id, outcomeAt: new Date() })
          .where(eq(supportEnrollments.id, enrollment.id)),
      );
    expect(await record()).toBe('no error');
    expect(await record()).toMatch(/outcome already recorded/);
    expect(
      await run((tx) =>
        tx.delete(supportEnrollments).where(eq(supportEnrollments.id, enrollment.id)),
      ),
    ).toMatch(/permission denied/);
  });

  it("refuses enrolling another school's student", async () => {
    const own = course(a);
    await run((tx) => tx.insert(supportCourses).values(own));
    expect(
      await run((tx) =>
        tx.insert(supportEnrollments).values({
          id: newId('supportEnrollment'),
          schoolId: a.school.id,
          courseId: own.id,
          studentId: b.student.id,
          enrolledBy: a.teacher.id,
        }),
      ),
    ).toMatch(/foreign key/);
  });
});
