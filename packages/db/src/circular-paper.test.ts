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
  communicationAdhesions,
  communicationPaperReads,
  communicationRecipients,
  communications,
  schools,
} from './schema';
import { withTenant } from './tenant';

/** Circulars between paper and register (HYB-3): «firmato sul foglio» and adhesions on paper. */
describe.skipIf(!HAS_TEST_DATABASE)('circulars signed on paper', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const circularOf = async (school: SeededSchool) => {
    const id = newId('communication');
    await dbs.owner.insert(communications).values({
      id,
      schoolId: school.school.id,
      authorId: school.teacher.id,
      scope: 'school',
      audience: { roles: ['teacher'] },
      title: 'Sciopero',
      body: 'Testo',
      adhesionKind: 'strike',
    });
    await dbs.owner.insert(communicationRecipients).values({
      schoolId: school.school.id,
      communicationId: id,
      userId: school.teacher.id,
    });
    return id;
  };
  const mark = (school: SeededSchool, communicationId: string) => ({
    id: newId('communicationPaperRead'),
    schoolId: school.school.id,
    communicationId,
    userId: school.teacher.id,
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

  it('keeps one standing paper mark per recipient, cancelled and never deleted', async () => {
    const communicationId = await circularOf(a);
    const first = mark(a, communicationId);
    expect(await run((tx) => tx.insert(communicationPaperReads).values(first))).toBe('no error');
    expect(
      await run((tx) => tx.insert(communicationPaperReads).values(mark(a, communicationId))),
    ).toMatch(/communication_paper_reads_standing_unique/);
    expect(
      await run((tx) =>
        tx
          .update(communicationPaperReads)
          .set({ recordedBy: a.teacher.id })
          .where(eq(communicationPaperReads.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(communicationPaperReads)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(communicationPaperReads.id, first.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.delete(communicationPaperReads).where(eq(communicationPaperReads.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.insert(communicationPaperReads).values(mark(a, communicationId))),
    ).toBe('no error');
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(communicationPaperReads),
    );
    expect(seen).toEqual([]);
  });

  it("refuses a paper mark on another school's circular, or for who is not a recipient", async () => {
    const other = await circularOf(b);
    expect(await run((tx) => tx.insert(communicationPaperReads).values(mark(a, other)))).toMatch(
      /communication_paper_reads_communication_fk|communication_paper_reads_recipient_fk/,
    );
    const mine = await circularOf(a);
    expect(
      await run((tx) =>
        tx.insert(communicationPaperReads).values({ ...mark(a, mine), userId: b.teacher.id }),
      ),
    ).toMatch(/communication_paper_reads_recipient_fk/);
  });

  it('adds an adhesion collected on paper with who recorded it, never edited', async () => {
    const communicationId = await circularOf(a);
    const id = newId('communicationAdhesion');
    expect(
      await run((tx) =>
        tx.insert(communicationAdhesions).values({
          id,
          schoolId: a.school.id,
          communicationId,
          userId: a.teacher.id,
          choice: 'join',
          recordedBy: a.teacher.id,
        }),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(communicationAdhesions)
          .set({ choice: 'not_join' })
          .where(eq(communicationAdhesions.id, id)),
      ),
    ).toMatch(/permission denied/);
  });

  it('lets the presidenza choose paper, register or both', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ circularAcknowledgement: 'paper', circularAdhesion: 'register' })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
