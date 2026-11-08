import { createDatabase, type DatabaseHandle } from '@registro/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_URL, HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { generateQueuedDrafts } from '../worker/timetable-drafts';

/**
 * The teachers' wishes from the register (ORA-5): the school decides whether it takes them, until
 * when, which kinds and among how many days a free day; the teacher writes them and reads, on the
 * published timetable, which ones were met and why not; the presidenza sees how many a draft meets.
 */
describe.skipIf(!HAS_TEST_DATABASE)('teachers’ wishes from the register, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let app: DatabaseHandle;
  let principal: Awaited<ReturnType<typeof addMember>>;
  let artId: string;
  let mathId: string;
  const settings = (over: Record<string, unknown> = {}) =>
    s.secretary.post('/timetable-generator/settings', {
      schoolYearId: s.yearId,
      days: [1, 2, 3, 4, 5],
      morningSlots: 2,
      profile: 'liceo',
      ...over,
    });
  const mine = async () =>
    (await s.teacher.client.get(`/timetable-generator/my-wishes?schoolYearId=${s.yearId}`)).json();
  const write = (body: Record<string, unknown>, client = s.teacher.client) =>
    client.post('/timetable-generator/my-wishes', { schoolYearId: s.yearId, ...body });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    app = createDatabase(APP_URL as string);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    mathId = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    const planning = (
      await s.secretary.get(`/timetable-generator?schoolYearId=${s.yearId}`)
    ).json();
    artId = planning.posts.find((p: { teachingId: string }) => p.teachingId !== mathId).teachingId;
  });

  afterAll(async () => {
    await app?.close();
    await h?.close();
  });

  it('keeps the wishes closed while the school does not take them', async () => {
    await created(settings());
    expect(await mine()).toMatchObject({
      accepts: false,
      open: false,
      kinds: ['free_day', 'start_from', 'end_by'],
      minFreeDays: 1,
      wishes: null,
      published: null,
    });
    expect(error(await write({ freeDayAmong: [5] }))).toEqual([422, 'wishes_not_accepted']);
  });

  it('closes them after the deadline set by the school', async () => {
    await created(settings({ acceptsWishes: true, wishesDeadline: '2000-01-31' }));
    expect(await mine()).toMatchObject({ accepts: true, open: false, deadline: '2000-01-31' });
    expect(error(await write({ freeDayAmong: [5] }))).toEqual([422, 'wishes_closed']);
  });

  it('checks the school’s own rules for the wishes', async () => {
    expect(error(await settings({ acceptsWishes: true, wishesMinFreeDays: 6 }))).toEqual([
      400,
      'bad_min_free_days',
    ]);
    expect(error(await settings({ acceptsWishes: true, wishKinds: [] }))).toEqual([
      400,
      'no_kinds',
    ]);
    await created(
      settings({
        acceptsWishes: true,
        wishesDeadline: '2099-12-31',
        wishKinds: ['free_day', 'start_from'],
        wishesMinFreeDays: 2,
      }),
    );
    const { settings: saved } = (
      await s.secretary.get(`/timetable-generator?schoolYearId=${s.yearId}`)
    ).json();
    expect(saved).toMatchObject({
      acceptsWishes: true,
      wishesDeadline: '2099-12-31',
      wishKinds: ['free_day', 'start_from'],
      wishesMinFreeDays: 2,
    });
  });

  it('lets the teacher write their wishes, keeping the hours away of the office', async () => {
    await created(
      s.secretary.post(`/timetable-generator/teachers/${s.teacher.userId}`, {
        schoolYearId: s.yearId,
        unavailable: [{ day: 3, slot: 1 }],
      }),
    );
    expect(error(await write({ endBy: 1 }))).toEqual([400, 'kind_not_accepted']);
    expect(error(await write({ freeDayAmong: [5] }))).toEqual([400, 'too_few_free_days']);
    expect(error(await write({ freeDayAmong: [6, 5] }))).toEqual([400, 'free_day_outside_week']);
    await created(write({ freeDayAmong: [5, 1], startFrom: 2 }));
    const me = await mine();
    expect(me).toMatchObject({
      open: true,
      week: { days: [1, 2, 3, 4, 5], slots: 2 },
      wishes: { freeDayAmong: [1, 5], startFrom: 2, endBy: null },
    });
    expect(me.wishes.sentAt).not.toBeNull();
    const { teachers } = (
      await s.secretary.get(`/timetable-generator?schoolYearId=${s.yearId}`)
    ).json();
    const rossi = teachers.find((t: { teacherId: string }) => t.teacherId === s.teacher.userId);
    expect(rossi.terms).toMatchObject({
      unavailable: [{ day: 3, slot: 1 }],
      freeDayAmong: [1, 5],
      startFrom: 2,
    });
  });

  it('is for the teachers only', async () => {
    expect(error(await write({ freeDayAmong: [1, 5] }, s.parent.client))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await write({ freeDayAmong: [1, 5] }, s.secretary))).toEqual([
      403,
      'role_required',
    ]);
    // A teacher with no post in the timetable of the year has nothing to wish for.
    const newcomer = await addMember(s, 'teacher', 'Prof. Gialli');
    expect(error(await write({ freeDayAmong: [1, 5] }, newcomer.client))).toEqual([
      422,
      'no_teaching_post',
    ]);
  });

  it('shows how many wishes a draft meets, and to the teacher why not', async () => {
    // Art 6 hours, Mathematics 4: the class fills its 10 hours, two a day.
    await created(s.secretary.post(`/timetable-generator/loads/${artId}`, { weeklyHours: 6 }));
    await created(s.secretary.post(`/timetable-generator/loads/${mathId}`, { weeklyHours: 4 }));
    const id = await created(
      principal.client.post('/timetable-generator/drafts', {
        schoolYearId: s.yearId,
        seed: 5,
        iterations: 20_000,
      }),
    );
    await generateQueuedDrafts(app.db, { onlySchools: [s.schoolId] });
    const [summary] = (
      await s.secretary.get(`/timetable-generator/drafts?schoolYearId=${s.yearId}`)
    ).json().drafts;
    expect(summary.wishes).toMatchObject({ teachers: 1, total: 2, considered: true });
    const draft = (await s.secretary.get(`/timetable-generator/drafts/${id}`)).json();
    expect(draft.wishOutcomes).toHaveLength(1);
    expect(draft.wishOutcomes[0].teacherName).toBe('Prof. Rossi');
    // From the second hour only: 5 hours in the week for 6 of lessons.
    expect(draft.wishOutcomes[0].outcomes[1]).toEqual({
      kind: 'start_from',
      label: 'Ingresso dalla 2ª ora',
      met: false,
      reason: 'Con 6 ore di lezione non c’è posto: così la settimana ne contiene al massimo 5.',
    });

    expect((await mine()).published).toBeNull();
    await created(
      principal.client.post(`/timetable-generator/drafts/${id}/publish`, {
        validFrom: '2026-10-01',
      }),
    );
    const { published } = await mine();
    expect(published).toMatchObject({ draftId: id, publishedFrom: '2026-10-01' });
    expect(published.outcomes.map((o: { label: string }) => o.label)).toEqual([
      'Giorno libero fra lunedì e venerdì',
      'Ingresso dalla 2ª ora',
    ]);
  });

  it('lets the office save the hours away after the school tightens its rules', async () => {
    // Rossi wished a free day among 2 days and entry from the 2nd hour; now the school wants a
    // free day among at least 3 days and no longer takes the entry hour.
    await created(settings({ acceptsWishes: true, wishKinds: ['free_day'], wishesMinFreeDays: 3 }));
    const terms = (over: Record<string, unknown> = {}) =>
      s.secretary.post(`/timetable-generator/teachers/${s.teacher.userId}`, {
        schoolYearId: s.yearId,
        unavailable: [{ day: 2, slot: 1 }],
        freeDayAmong: [1, 5],
        startFrom: 2,
        ...over,
      });
    // The stored wishes come back unchanged: the hours away still save.
    await created(terms());
    // A wish the office changes must follow the rules of today.
    expect(error(await terms({ freeDayAmong: [1, 4] }))).toEqual([400, 'too_few_free_days']);
    expect(error(await terms({ startFrom: 1 }))).toEqual([400, 'kind_not_accepted']);
  });
});
