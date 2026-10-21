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
import { communicationAdhesions, communicationRecipients, communications } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('circulars', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
  const draft = () => ({
    id: newId('communication'),
    schoolId: a.school.id,
    authorId: a.teacher.id,
    scope: 'people' as const,
    title: 'Sciopero del 30 ottobre',
    body: 'Comunicazione obbligatoria.',
    status: 'draft' as const,
    adhesionKind: 'strike' as const,
  });
  const publish = (id: string, number: number | null) =>
    run((tx) =>
      tx
        .update(communications)
        .set({
          status: 'published',
          number,
          schoolYearId: a.year.id,
          publishedAt: new Date(),
          publishedBy: a.teacher.id,
        })
        .where(eq(communications.id, id)),
    );

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('publishes a draft once, with a number unique in the year', async () => {
    const first = draft();
    const second = draft();
    await run((tx) => tx.insert(communications).values([first, second]));
    expect(
      await run((tx) =>
        tx
          .insert(communicationRecipients)
          .values({ schoolId: a.school.id, communicationId: first.id, userId: a.teacher.id }),
      ),
    ).toMatch(/a draft has no recipients/);
    expect(await publish(first.id, null)).toMatch(/published with its number/);
    expect(await publish(first.id, 1)).toBe('no error');
    expect(await publish(first.id, 2)).toMatch(/already published/);
    expect(await publish(second.id, 1)).toMatch(/communications_number_unique/);
    expect(
      await run((tx) =>
        tx.update(communications).set({ title: 'Cambiato' }).where(eq(communications.id, first.id)),
      ),
    ).toMatch(/permission denied/);
  });

  it('keeps a plain communication out of the numbering', async () => {
    const plain = { ...draft(), status: 'published' as const, adhesionKind: null };
    await run((tx) => tx.insert(communications).values(plain));
    expect(await publish(plain.id, 3)).toMatch(/already published/);
    expect(await run((tx) => tx.insert(communications).values({ ...draft(), number: 9 }))).toMatch(
      /communications_number_check/,
    );
    expect(
      await run((tx) =>
        tx.insert(communications).values({ ...draft(), scope: 'campus', campusId: null }),
      ),
    ).toMatch(/communications_campus_check/);
  });

  it('takes adhesions only from recipients, and never edits them', async () => {
    const circular = draft();
    await run((tx) => tx.insert(communications).values(circular));
    expect(await publish(circular.id, 10)).toBe('no error');
    const answer = {
      id: newId('communicationAdhesion'),
      schoolId: a.school.id,
      communicationId: circular.id,
      userId: a.teacher.id,
      choice: 'undecided' as const,
    };
    expect(await run((tx) => tx.insert(communicationAdhesions).values(answer))).toMatch(
      /communication_adhesions_recipient_fk/,
    );
    await run((tx) =>
      tx
        .insert(communicationRecipients)
        .values({ schoolId: a.school.id, communicationId: circular.id, userId: a.teacher.id }),
    );
    expect(await run((tx) => tx.insert(communicationAdhesions).values(answer))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(communicationAdhesions)
          .set({ choice: 'join' })
          .where(eq(communicationAdhesions.id, answer.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx.delete(communicationAdhesions).where(eq(communicationAdhesions.id, answer.id)),
      ),
    ).toMatch(/permission denied/);
    const seenByB = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(communicationAdhesions),
    );
    expect(seenByB).toEqual([]);
  });
});
