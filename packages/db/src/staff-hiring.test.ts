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
  hiringConvocations,
  hiringPostClasses,
  hiringPosts,
  hiringRankingEntries,
  schools,
} from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)("graduatorie d'istituto and convocations (PERS-9)", () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const entry = (school: SeededSchool, position = 1) => ({
    id: newId('hiringRankingEntry'),
    schoolId: school.school.id,
    ranking: 'A-12',
    band: 1,
    position,
    familyName: 'Verdi',
    givenName: 'Giulia',
    taxCode: 'VRDGLI85M41H501Z',
    email: 'giulia.verdi@example.test',
    importedBy: school.teacher.id,
  });
  const post = (school: SeededSchool) => ({
    id: newId('hiringPost'),
    schoolId: school.school.id,
    ranking: 'A-12',
    role: 'teacher',
    employmentKind: 'short_term' as const,
    weeklyMinutes: 1080,
    startsOn: '2026-11-10',
    endsOn: '2026-12-20',
    reason: 'Supplenza breve',
    createdBy: school.teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("keeps each school's rankings to itself, one aspirant per place, cancelled never deleted", async () => {
    const e = entry(a);
    expect(await run((tx) => tx.insert(hiringRankingEntries).values(e))).toBe('no error');
    expect(await run((tx) => tx.insert(hiringRankingEntries).values(entry(a)))).toMatch(
      /hiring_ranking_entries_place_unique/,
    );
    expect(
      await run((tx) => tx.insert(hiringRankingEntries).values({ ...entry(a, 2), band: 4 })),
    ).toMatch(/hiring_ranking_entries_band_check/);
    expect(
      await run((tx) => tx.update(hiringRankingEntries).set({ email: 'x@example.test' })),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(hiringRankingEntries)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'Nuova' })
          .where(eq(hiringRankingEntries.id, e.id)),
      ),
    ).toBe('no error');
    // The place is free again once the old entry is cancelled.
    expect(await run((tx) => tx.insert(hiringRankingEntries).values(entry(a)))).toBe('no error');
    expect(
      await run((tx) => tx.delete(hiringRankingEntries).where(eq(hiringRankingEntries.id, e.id))),
    ).toMatch(/permission denied/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(hiringRankingEntries),
    );
    expect(seen).toEqual([]);
  });

  it('lets a post, its classes and its convocations point only at rows of the same school', async () => {
    const p = post(a);
    expect(await run((tx) => tx.insert(hiringPosts).values(p))).toBe('no error');
    expect(
      await run((tx) => tx.insert(hiringPosts).values({ ...post(a), role: 'principal' })),
    ).toMatch(/hiring_posts_role_check/);
    expect(
      await run((tx) =>
        tx.insert(hiringPostClasses).values({
          id: newId('hiringPostClass'),
          schoolId: a.school.id,
          postId: p.id,
          classGroupId: b.classGroup.id,
          subjectId: a.subject.id,
        }),
      ),
    ).toMatch(/hiring_post_classes_class_fk/);
    const other = entry(b, 5);
    expect(
      await run(
        (tx) => tx.insert(hiringRankingEntries).values(other),
        () => b,
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(hiringConvocations).values({
          id: newId('hiringConvocation'),
          schoolId: a.school.id,
          postId: p.id,
          entryId: other.id,
          respondBy: new Date(),
          convokedBy: a.teacher.id,
        }),
      ),
    ).toMatch(/hiring_convocations_entry_fk/);
  });

  it('records an answer once with its time, and the mail state of the worker', async () => {
    const p = post(a);
    const e = entry(a, 7);
    const id = newId('hiringConvocation');
    expect(
      await run(async (tx) => {
        await tx.insert(hiringPosts).values(p);
        await tx.insert(hiringRankingEntries).values(e);
        await tx.insert(hiringConvocations).values({
          id,
          schoolId: a.school.id,
          postId: p.id,
          entryId: e.id,
          respondBy: new Date(),
          convokedBy: a.teacher.id,
        });
      }),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(hiringConvocations).set({ answer: 'maybe', answeredAt: new Date() }),
      ),
    ).toMatch(/hiring_convocations_answer_check/);
    expect(
      await run((tx) =>
        tx
          .update(hiringConvocations)
          .set({ mailStatus: 'sent', mailAttempts: 1, mailSentAt: new Date() })
          .where(eq(hiringConvocations.id, id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(hiringConvocations)
          .set({ answer: 'refused', answeredAt: new Date(), answeredBy: a.teacher.id })
          .where(eq(hiringConvocations.id, id)),
      ),
    ).toBe('no error');
    // An answer is an act: it is not rewritten.
    expect(
      await run((tx) =>
        tx
          .update(hiringConvocations)
          .set({ answer: 'accepted', answeredAt: new Date() })
          .where(eq(hiringConvocations.id, id)),
      ),
    ).toMatch(/already answered/);
    expect(
      await run((tx) =>
        tx.update(hiringConvocations).set({ postId: p.id }).where(eq(hiringConvocations.id, id)),
      ),
    ).toMatch(/permission denied/);
  });

  it('never withdraws a convocation that was accepted', async () => {
    const p = post(a);
    const e = entry(a, 8);
    const id = newId('hiringConvocation');
    expect(
      await run(async (tx) => {
        await tx.insert(hiringPosts).values(p);
        await tx.insert(hiringRankingEntries).values(e);
        await tx.insert(hiringConvocations).values({
          id,
          schoolId: a.school.id,
          postId: p.id,
          entryId: e.id,
          respondBy: new Date(),
          convokedBy: a.teacher.id,
          answer: 'accepted',
          answeredAt: new Date(),
          answeredBy: a.teacher.id,
        });
      }),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(hiringConvocations)
          .set({
            cancelledAt: new Date(),
            cancelledBy: a.teacher.id,
            cancellationReason: 'Ritirata per errore',
          })
          .where(eq(hiringConvocations.id, id)),
      ),
    ).toMatch(/already accepted/);
  });

  it("lets the presidenza change the school's way of convoking", async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            hiringConvokeCount: 3,
            hiringResponseHours: 48,
            hiringExcludeRefusals: false,
            hiringOfferToEmployed: true,
            hiringContactNote: 'Rispondere a supplenze@example.test',
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(schools).set({ hiringConvokeCount: 0 }).where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_hiring_check/);
  });
});
