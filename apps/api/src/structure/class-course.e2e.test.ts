import { auditLog } from '@registro/db';
import { newId } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** The course and campus of a class already created (WEBAPI-15). */
describe.skipIf(!HAS_TEST_DATABASE)('course and campus of a class (WEBAPI-15)', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    ids.course = await created(
      s.secretary.post('/courses', { name: 'Servizi commerciali', vocational: true }),
    );
    ids.campus = await created(s.secretary.post('/campuses', { name: 'Sede di via Roma' }));
  });

  afterAll(async () => {
    await h?.close();
  });

  const classOf = async () =>
    (await s.secretary.get(`/classes?schoolYearId=${s.yearId}`))
      .json()
      .find((c: { id: string }) => c.id === s.classId);

  it('lets the office put a class in a course and a campus, then take it out', async () => {
    const path = `/classes/${s.classId}/course`;
    await created(s.secretary.post(path, { courseId: ids.course, campusId: ids.campus }));
    expect(await classOf()).toMatchObject({ courseId: ids.course, campusId: ids.campus });
    await created(s.secretary.post(path, { courseId: ids.course, campusId: null }));
    expect(await classOf()).toMatchObject({ courseId: ids.course, campusId: null });
    const [entry] = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.schoolId, s.schoolId), eq(auditLog.action, 'class.set_course')))
      .orderBy(auditLog.occurredAt);
    expect(entry?.details).toMatchObject({
      from: { courseId: null, campusId: null },
      to: { courseId: ids.course, campusId: ids.campus },
    });
  });

  it('refuses teachers, unknown courses and classes, and a body without both fields', async () => {
    const path = `/classes/${s.classId}/course`;
    const body = { courseId: ids.course, campusId: null };
    expect(error(await s.teacher.client.post(path, body))).toEqual([403, 'role_required']);
    expect(
      error(await s.secretary.post(path, { courseId: newId('course'), campusId: null })),
    ).toEqual([404, 'course_not_found']);
    expect(error(await s.secretary.post(`/classes/${newId('classGroup')}/course`, body))).toEqual([
      404,
      'class_not_found',
    ]);
    expect((await s.secretary.post(path, { courseId: ids.course })).statusCode).toBe(400);
  });
});
