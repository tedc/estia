import {
  hourBankEntries,
  lessonSignatures,
  lessons,
  substitutions,
  supportCourses,
  supportSessions,
} from '@registro/db';
import { newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

/**
 * Ore eccedenti e attività aggiuntive (PERS-14): the register adds up, by teacher and month, the
 * signed substitutions not done to recover owed minutes and the meetings of support courses.
 * The acts are written directly: their own flows are tested in substitutions/, cover/, support/.
 */
describe.skipIf(!HAS_TEST_DATABASE)('extra hours of the teachers, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let other: SchoolFixture;
  let principal: { userId: string; client: Client };
  const range = 'from=2026-10&to=2026-11';

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    other = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    const posts = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    const teachingId = posts.find((p: { subjectId: string }) => p.subjectId === s.subjectId).id;
    const cancelled = {
      cancelledAt: new Date(),
      cancelledBy: principal.userId,
      cancellationReason: 'Errore',
    };
    const db = h.owner.db;

    /** A substitution by Prof. Bianchi, signed on a lesson of `minutes` unless told otherwise. */
    async function substitution(
      date: string,
      slot: number,
      opts: { signed?: boolean; minutes?: number; lessonCancelled?: boolean; cancelled?: boolean },
    ) {
      const id = newId('substitution');
      await db.insert(substitutions).values({
        id,
        schoolId: s.schoolId,
        classGroupId: s.classId,
        teachingId,
        date,
        slot,
        substituteId: s.otherTeacher.userId,
        authorisedBy: principal.userId,
        ...(opts.cancelled ? cancelled : {}),
      });
      if (opts.signed !== false) {
        const lessonId = newId('lesson');
        await db.insert(lessons).values({
          id: lessonId,
          schoolId: s.schoolId,
          classGroupId: s.classId,
          subjectId: s.subjectId,
          date,
          slot,
          durationMinutes: opts.minutes ?? 50,
          topic: 'Il Barocco',
          ...(opts.lessonCancelled ? cancelled : {}),
        });
        await db.insert(lessonSignatures).values({
          schoolId: s.schoolId,
          lessonId,
          teacherId: s.otherTeacher.userId,
          role: 'substitute',
          substitutionId: id,
        });
      }
      return id;
    }

    await substitution('2026-10-05', 1, {});
    const recovered = await substitution('2026-10-05', 2, {});
    await db.insert(hourBankEntries).values({
      id: newId('hourBankEntry'),
      schoolId: s.schoolId,
      teacherId: s.otherTeacher.userId,
      date: '2026-10-05',
      kind: 'recovered',
      minutes: 50,
      substitutionId: recovered,
      recordedBy: principal.userId,
    });
    await substitution('2026-10-06', 3, { signed: false });
    await substitution('2026-10-06', 4, { lessonCancelled: true });
    await substitution('2026-10-07', 2, { cancelled: true });
    await substitution('2026-11-03', 1, { minutes: 60 });

    async function course(kind: 'recovery_course' | 'enrichment') {
      const id = newId('supportCourse');
      await db.insert(supportCourses).values({
        id,
        schoolId: s.schoolId,
        schoolYearId: s.yearId,
        kind,
        subjectId: kind === 'enrichment' ? null : s.subjectId,
        title: kind === 'enrichment' ? 'Potenziamento di arte' : 'Recupero di arte',
        teacherId: s.teacher.userId,
        startsOn: '2026-10-01',
        endsOn: '2026-12-20',
        createdBy: principal.userId,
      });
      return id;
    }
    const session = (courseId: string, date: string, minutes: number, isCancelled = false) =>
      db.insert(supportSessions).values({
        id: newId('supportSession'),
        schoolId: s.schoolId,
        courseId,
        date,
        durationMinutes: minutes,
        topic: 'Il Gotico',
        recordedBy: s.teacher.userId,
        ...(isCancelled ? cancelled : {}),
      });
    const recovery = await course('recovery_course');
    await session(recovery, '2026-10-20', 90);
    await session(recovery, '2026-10-21', 60, true);
    await session(await course('enrichment'), '2026-10-22', 120);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('adds up signed, not recovered, not annulled hours by teacher and month', async () => {
    const report = (await s.secretary.get(`/staff-extra-hours?${range}`)).json();
    expect(report.rules).toEqual({
      supportKinds: ['recovery_course', 'help_desk'],
      substitutionUnit: 'lesson',
    });
    const none = { recovery_course: 0, help_desk: 0, enrichment: 0 };
    expect(report.rows).toEqual([
      {
        userId: s.otherTeacher.userId,
        displayName: 'Prof. Bianchi',
        month: '2026-10',
        substitutions: 1,
        substitutionMinutes: 60,
        supportMinutes: none,
        totalMinutes: 60,
      },
      {
        userId: s.otherTeacher.userId,
        displayName: 'Prof. Bianchi',
        month: '2026-11',
        substitutions: 1,
        substitutionMinutes: 60,
        supportMinutes: none,
        totalMinutes: 60,
      },
      {
        userId: s.teacher.userId,
        displayName: 'Prof. Rossi',
        month: '2026-10',
        substitutions: 0,
        substitutionMinutes: 0,
        supportMinutes: { ...none, recovery_course: 90 },
        totalMinutes: 90,
      },
    ]);
  });

  it('lets a teacher read their own hours only', async () => {
    const mine = (await s.teacher.client.get(`/staff-extra-hours?${range}`)).json();
    expect(mine.rows.map((r: { userId: string }) => r.userId)).toEqual([s.teacher.userId]);
    expect(
      error(
        await s.teacher.client.get(`/staff-extra-hours?${range}&userId=${s.otherTeacher.userId}`),
      ),
    ).toEqual([403, 'role_required']);
    expect(error(await s.secretary.get('/staff-extra-hours?from=2026-11&to=2026-10'))).toEqual([
      400,
      'dates_out_of_order',
    ]);
  });

  it('counts as the school chooses, and exports a spreadsheet', async () => {
    expect(
      error(
        await s.secretary.post('/school/extra-hours-settings', {
          supportKinds: ['recovery_course', 'enrichment'],
          substitutionUnit: 'minutes',
        }),
      ),
    ).toEqual([403, 'role_required']);
    await created(
      principal.client.post('/school/extra-hours-settings', {
        supportKinds: ['recovery_course', 'enrichment'],
        substitutionUnit: 'minutes',
      }),
    );
    const report = (
      await s.secretary.get(`/staff-extra-hours?${range}&userId=${s.teacher.userId}`)
    ).json();
    expect(report.rows).toMatchObject([
      { month: '2026-10', supportMinutes: { recovery_course: 90, enrichment: 120 } },
    ]);
    const bianchi = (
      await s.secretary.get(`/staff-extra-hours?${range}&userId=${s.otherTeacher.userId}`)
    ).json();
    expect(bianchi.rows.map((r: { substitutionMinutes: number }) => r.substitutionMinutes)).toEqual(
      [50, 60],
    );
    const csv = await s.secretary.get(`/staff-extra-hours/csv?${range}`);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body).toContain('Prof. Rossi');
    expect(csv.body).toContain('3,50');
  });

  it('never shows the hours of another school', async () => {
    const report = (await other.secretary.get(`/staff-extra-hours?${range}`)).json();
    expect(report.rows).toEqual([]);
  });
});
