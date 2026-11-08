import { createDatabase, type DatabaseHandle, timetableDrafts, withTenant } from '@registro/db';
import type { Id } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_URL, HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { generateQueuedDrafts } from '../worker/timetable-drafts';

interface Hour {
  day: number;
  slot: number;
  classGroupId: string;
  subjectName: string;
  locked: boolean;
}

/**
 * Changes by hand in a draft of the timetable (ORA-4): two hours of a class swapped, refused when
 * a hard rule breaks; locked hours kept by «Rigenera»; a draft left running goes back in the queue.
 *
 * Three days of two hours. Prof. Bianchi teaches mathematics 3 hours in 4ª B and 3 in 5ª A: every
 * hour of his week is taken, so moving one of his hours always clashes.
 */
describe.skipIf(!HAS_TEST_DATABASE)('changes by hand in a timetable draft, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let app: DatabaseHandle;
  let principal: Awaited<ReturnType<typeof addMember>>;
  let draftId: string;
  const work = () => generateQueuedDrafts(app.db, { onlySchools: [s.schoolId] });
  const draft = async (id = draftId) =>
    (await s.secretary.get(`/timetable-generator/drafts/${id}`)).json();
  const hoursOf = async (classGroupId: string, id = draftId): Promise<Hour[]> =>
    (await draft(id)).placements.filter((p: Hour) => p.classGroupId === classGroupId);
  const swap = (from: Hour, to: Hour, client = principal.client) =>
    client.post(`/timetable-generator/drafts/${draftId}/swap`, {
      classGroupId: from.classGroupId,
      from: { day: from.day, slot: from.slot },
      to: { day: to.day, slot: to.slot },
    });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    app = createDatabase(APP_URL as string);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    const verdi = await addMember(s, 'teacher', 'Prof. Verdi');
    const physics = await created(s.secretary.post('/subjects', { name: 'Fisica' }));
    const teach = (classGroupId: string, subjectId: string, teacherId: string) =>
      created(
        s.secretary.post('/teachings', {
          schoolYearId: s.yearId,
          teacherId,
          classGroupId,
          subjectId,
        }),
      );
    const loads: [string, number][] = [
      [await teach(s.classId, s.otherSubjectId, s.otherTeacher.userId), 3],
      [await teach(s.classId, physics, verdi.userId), 1],
      [await teach(s.otherClassId, s.otherSubjectId, s.otherTeacher.userId), 3],
      [await teach(s.otherClassId, physics, verdi.userId), 3],
    ];
    const planning = (
      await s.secretary.get(`/timetable-generator?schoolYearId=${s.yearId}`)
    ).json();
    const art = planning.posts.find(
      (p: { subjectId: string }) => p.subjectId === s.subjectId,
    ).teachingId;
    loads.push([art, 2]);
    await created(
      s.secretary.post('/timetable-generator/settings', {
        schoolYearId: s.yearId,
        days: [1, 2, 3],
        morningSlots: 2,
        profile: 'liceo',
      }),
    );
    for (const [teachingId, weeklyHours] of loads)
      await created(s.secretary.post(`/timetable-generator/loads/${teachingId}`, { weeklyHours }));
    draftId = await created(
      principal.client.post('/timetable-generator/drafts', {
        schoolYearId: s.yearId,
        seed: 5,
        iterations: 20_000,
      }),
    );
    await work();
  });

  afterAll(async () => {
    await app?.close();
    await h?.close();
  });

  it('refuses a swap that breaks a hard rule, saying which as in the report', async () => {
    expect(await draft()).toMatchObject({ ok: true, editedAt: null, locked: [] });
    const hours = await hoursOf(s.classId);
    const math = hours.find((p) => p.subjectName === 'Matematica') as Hour;
    const art = hours.find((p) => p.subjectName === 'Storia dell’arte') as Hour;
    const response = await swap(math, art);
    expect(error(response)).toEqual([422, 'swap_breaks_rules']);
    expect(response.json().error.message).toMatch(
      /^Lo scambio rompe una regola rigida: Prof\. Bianchi in due classi/,
    );
    expect(error(await swap(math, art, s.secretary))).toEqual([403, 'role_required']);
  });

  it('swaps two hours of a class when no hard rule breaks, and counts the costs again', async () => {
    const hours = await hoursOf(s.classId);
    const physics = hours.find((p) => p.subjectName === 'Fisica') as Hour;
    const art = hours.find((p) => p.subjectName === 'Storia dell’arte') as Hour;
    await created(swap(physics, art));
    const after = await hoursOf(s.classId);
    const at = (p: Hour) => after.find((x) => x.day === p.day && x.slot === p.slot)?.subjectName;
    expect(at(physics)).toBe('Storia dell’arte');
    expect(at(art)).toBe('Fisica');
    const d = await draft();
    expect(d.ok).toBe(true);
    expect(d.editedAt).not.toBeNull();
  });

  it('locks hours: they cannot be swapped and «Rigenera» keeps them where they are', async () => {
    const hours = await hoursOf(s.classId);
    const physics = hours.find((p) => p.subjectName === 'Fisica') as Hour;
    const art = hours.find((p) => p.subjectName === 'Storia dell’arte') as Hour;
    const lock = (list: Pick<Hour, 'classGroupId' | 'day' | 'slot'>[]) =>
      principal.client.post(`/timetable-generator/drafts/${draftId}/locks`, {
        hours: list.map(({ classGroupId, day, slot }) => ({ classGroupId, day, slot })),
      });
    expect(error(await lock([{ classGroupId: s.classId, day: 4, slot: 1 }]))).toEqual([
      422,
      'hour_not_found',
    ]);
    await created(lock([physics, art]));
    const locked = await hoursOf(s.classId);
    expect(locked.filter((p) => p.locked)).toHaveLength(2);
    expect(error(await swap(physics, art))).toEqual([422, 'hour_locked']);

    const nextId = await created(
      principal.client.post(`/timetable-generator/drafts/${draftId}/regenerate`, { seed: 99 }),
    );
    expect(await work()).toMatchObject({ done: 1 });
    const next = await draft(nextId);
    expect(next).toMatchObject({ status: 'done', ok: true, basedOnId: draftId, seed: 99 });
    expect(next.locked).toHaveLength(2);
    const kept = next.placements.filter((p: Hour) => p.locked);
    expect(kept.map((p: Hour) => [p.day, p.slot, p.subjectName]).sort()).toEqual(
      [
        [physics.day, physics.slot, 'Fisica'],
        [art.day, art.slot, 'Storia dell’arte'],
      ].sort(),
    );
  });

  it('puts back in the queue a draft left running by a worker that stopped', async () => {
    const id = await created(
      principal.client.post('/timetable-generator/drafts', {
        schoolYearId: s.yearId,
        seed: 3,
        iterations: 5000,
      }),
    );
    await withTenant(app.db, s.schoolId as Id<'school'>, (tx) =>
      tx
        .update(timetableDrafts)
        .set({ status: 'running', startedAt: new Date(Date.now() - 60 * 60 * 1000) })
        .where(eq(timetableDrafts.id, id)),
    );
    expect(await work()).toEqual({ done: 1, failed: 0, requeued: 1 });
    expect((await draft(id)).status).toBe('done');
  });

  it('refuses a published draft changed by hand, and locked hours outside the new week', async () => {
    const list = (
      await s.secretary.get(`/timetable-generator/drafts?schoolYearId=${s.yearId}`)
    ).json().drafts;
    const regenerated = list.find((d: { basedOnId: string | null }) => d.basedOnId === draftId);
    await created(
      principal.client.post(`/timetable-generator/drafts/${regenerated.id}/publish`, {
        validFrom: '2026-10-01',
      }),
    );
    const hours = (await draft(regenerated.id)).placements.filter(
      (p: Hour) => p.classGroupId === s.classId && !p.locked,
    );
    const response = await principal.client.post(
      `/timetable-generator/drafts/${regenerated.id}/swap`,
      {
        classGroupId: s.classId,
        from: { day: hours[0].day, slot: hours[0].slot },
        to: { day: hours[1].day, slot: hours[1].slot },
      },
    );
    expect(error(response)).toEqual([422, 'already_published']);

    // Thursday to Saturday: the hours locked from Monday to Wednesday no longer fit.
    await created(
      s.secretary.post('/timetable-generator/settings', {
        schoolYearId: s.yearId,
        days: [4, 5, 6],
        morningSlots: 2,
        profile: 'liceo',
      }),
    );
    const again = await principal.client.post(
      `/timetable-generator/drafts/${draftId}/regenerate`,
      {},
    );
    expect(error(again)).toEqual([422, 'locked_hours_invalid']);
    expect(again.json().error.message).toMatch(/fuori dalla giornata della classe/);
  });
});
