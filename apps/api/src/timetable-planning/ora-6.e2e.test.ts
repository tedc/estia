import { createDatabase, type DatabaseHandle } from '@registro/db';
import { newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_URL, HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { generateQueuedDrafts } from '../worker/timetable-drafts';

interface Placement {
  day: number;
  slot: number;
  classGroupId: string;
  subjectName: string;
  teachingIds: string[];
}

/**
 * Lessons at the same time (ORA-6): religion of 4ª B and 5ª A is one group of students with one
 * teacher; the alternative activity has one teacher for both classes. The school puts them in a
 * set, and the generator places them at the same hour in both classes.
 */
describe.skipIf(!HAS_TEST_DATABASE)('lessons at the same time, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let app: DatabaseHandle;
  let principal: Awaited<ReturnType<typeof addMember>>;
  const posts: Record<string, string> = {};
  const planning = async () =>
    (await s.secretary.get(`/timetable-generator?schoolYearId=${s.yearId}`)).json();
  const post = (body: Record<string, unknown>) =>
    created(s.secretary.post('/teachings', { schoolYearId: s.yearId, ...body }));

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    app = createDatabase(APP_URL as string);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    const religionTeacher = await addMember(s, 'teacher', 'Prof. Gialli');
    const mathTeacher = await addMember(s, 'teacher', 'Prof. Viola');
    const religion = await created(s.secretary.post('/subjects', { name: 'Religione' }));
    const alternative = await created(
      s.secretary.post('/subjects', { name: 'Attività alternativa' }),
    );
    const group = await created(
      s.secretary.post('/study-groups', {
        schoolYearId: s.yearId,
        kind: 'religion',
        name: 'Religione 4ª B e 5ª A',
      }),
    );
    posts.art = (await planning()).posts[0].teachingId;
    posts.math = await post({
      teacherId: mathTeacher.userId,
      classGroupId: s.otherClassId,
      subjectId: s.otherSubjectId,
    });
    for (const [key, classGroupId] of [
      ['4B', s.classId],
      ['5A', s.otherClassId],
    ] as const) {
      posts[`rel${key}`] = await post({
        teacherId: religionTeacher.userId,
        classGroupId,
        subjectId: religion,
        studyGroupId: group,
        kind: 'religion',
      });
      posts[`alt${key}`] = await post({
        teacherId: s.otherTeacher.userId,
        classGroupId,
        subjectId: alternative,
      });
    }
    await created(
      s.secretary.post('/timetable-generator/settings', {
        schoolYearId: s.yearId,
        days: [1],
        morningSlots: 2,
        profile: 'liceo',
      }),
    );
    for (const id of Object.values(posts))
      await created(s.secretary.post(`/timetable-generator/loads/${id}`, { weeklyHours: 1 }));
  });

  afterAll(async () => {
    await app?.close();
    await h?.close();
  });

  it('counts religion and its alternative apart until the school puts them together', async () => {
    const before = await planning();
    expect(before.parallelSets).toEqual([]);
    expect(
      before.posts.find((p: { teachingId: string }) => p.teachingId === posts.rel4B),
    ).toMatchObject({ studyGroupName: 'Religione 4ª B e 5ª A' });
    expect(before.problems).toContain('4ª B: 3 ore di lezione, la settimana ne tiene 2.');
  });

  it('checks the posts of a set and keeps it inside the school', async () => {
    const make = (teachingIds: string[]) =>
      s.secretary.post('/timetable-generator/parallel-sets', {
        schoolYearId: s.yearId,
        name: 'Religione e alternativa',
        teachingIds,
      });
    expect(error(await make([posts.rel4B as string]))).toEqual([400, 'validation_failed']);
    expect(error(await make([posts.rel4B as string, newId('teaching')]))).toEqual([
      400,
      'post_not_found',
    ]);
    const id = await created(make([posts.rel4B, posts.alt4B, posts.alt5A].map((p) => p as string)));
    expect(error(await make([posts.alt4B as string, posts.math as string]))).toEqual([
      400,
      'post_in_other_set',
    ]);
    const other = await setUpSchool(h);
    expect(
      error(
        await other.secretary.post(`/timetable-generator/parallel-sets/${id}`, {
          name: 'Altro',
          teachingIds: [posts.rel4B, posts.alt4B],
        }),
      ),
    ).toEqual([404, 'parallel_set_not_found']);
    const after = await planning();
    expect(after.parallelSets).toMatchObject([{ id, name: 'Religione e alternativa' }]);
    expect(after.classHours.map((c: { hours: number }) => c.hours)).toEqual([2, 2]);
    expect(after.problems).toEqual([]);
  });

  it('places the set at the same hour in both classes, as one lesson in each', async () => {
    await created(
      principal.client.post('/timetable-generator/drafts', {
        schoolYearId: s.yearId,
        seed: 5,
        iterations: 5000,
      }),
    );
    expect(await generateQueuedDrafts(app.db, { onlySchools: [s.schoolId] })).toMatchObject({
      done: 1,
    });
    const [summary] = (
      await s.secretary.get(`/timetable-generator/drafts?schoolYearId=${s.yearId}`)
    ).json().drafts;
    const draft = (await s.secretary.get(`/timetable-generator/drafts/${summary.id}`)).json();
    expect(draft.violations).toEqual([]);
    expect(draft.ok).toBe(true);
    const together = draft.placements.filter((p: Placement) =>
      p.teachingIds.some((t) => t === posts.rel4B || t === posts.rel5A),
    );
    expect(together).toHaveLength(2);
    expect(new Set(together.map((p: Placement) => `${p.day}|${p.slot}`)).size).toBe(1);
    expect(together[0].subjectName).toMatch(/Religione/);
    expect(together[0].subjectName).toMatch(/Attività alternativa/);
    expect(together.flatMap((p: Placement) => p.teachingIds).sort()).toEqual(
      [posts.rel4B, posts.alt4B, posts.rel5A, posts.alt5A].sort(),
    );
  });

  it('renames a set and archives it: the posts go back to their own hours', async () => {
    const [set] = (await planning()).parallelSets;
    await created(
      s.secretary.post(`/timetable-generator/parallel-sets/${set.id}`, {
        name: 'Ora di religione',
        teachingIds: set.teachingIds,
      }),
    );
    expect((await planning()).parallelSets[0].name).toBe('Ora di religione');
    await created(s.secretary.post(`/timetable-generator/parallel-sets/${set.id}/archive`, {}));
    expect((await planning()).parallelSets).toEqual([]);
    expect(
      error(await s.secretary.post(`/timetable-generator/parallel-sets/${set.id}/archive`, {})),
    ).toEqual([404, 'parallel_set_not_found']);
  });
});
