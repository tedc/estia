import { newId } from '@registro/domain';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import { attachments, publicNotices, transparencyItems, transparencySections } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('albo online and Amministrazione trasparente', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
  const sha = 'd'.repeat(64);
  const notice = (number: number) => ({
    id: newId('publicNotice'),
    schoolId: a.school.id,
    year: 2026,
    number,
    registeredAt: new Date('2026-10-21T08:00:00Z'),
    publishedBy: a.teacher.id,
    kind: 'decree' as const,
    subject: 'Decreto di nomina della commissione',
    publishedFrom: '2026-10-21',
    publishedUntil: '2026-11-04',
    documentSha256: sha,
  });
  const file = (
    ownerKind: 'public_notice' | 'transparency_item',
    ownerId: string,
    sha256 = sha,
  ) => ({
    id: newId('attachment'),
    schoolId: a.school.id,
    ownerKind,
    ownerId,
    filename: 'atto.pdf',
    contentType: 'application/pdf',
    sizeBytes: 10,
    sha256,
    storageKey: `${a.school.id}/${newId('attachment')}`,
    uploadedBy: a.teacher.id,
  });
  const sectionId = newId('transparencySection');

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    await run((tx) =>
      tx.insert(transparencySections).values({
        id: sectionId,
        schoolId: a.school.id,
        slug: 'bilanci',
        title: 'Bilanci',
        position: 1,
        createdBy: a.teacher.id,
      }),
    );
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('numbers each year from 1 without holes, with a period that ends after it starts', async () => {
    expect(await run((tx) => tx.insert(publicNotices).values(notice(2)))).toMatch(
      /albo number out of sequence/,
    );
    expect(await run((tx) => tx.insert(publicNotices).values(notice(1)))).toBe('no error');
    expect(await run((tx) => tx.insert(publicNotices).values(notice(1)))).toMatch(
      /albo number out of sequence/,
    );
    expect(
      await run((tx) =>
        tx.insert(publicNotices).values({ ...notice(2), publishedUntil: '2026-10-20' }),
      ),
    ).toMatch(/public_notices_period_check/);
    expect(
      await run((tx) =>
        tx
          .insert(publicNotices)
          .values({ ...notice(2), registeredAt: new Date('2026-12-31T23:30:00Z') }),
      ),
    ).toMatch(/public_notices_year_check/);
  });

  it('is never changed nor deleted, only annulled once', async () => {
    const row = notice(2);
    expect(await run((tx) => tx.insert(publicNotices).values(row))).toBe('no error');
    const where = eq(publicNotices.id, row.id);
    expect(
      await run((tx) => tx.update(publicNotices).set({ subject: 'Altro' }).where(where)),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx.update(publicNotices).set({ publishedUntil: '2027-01-01' }).where(where),
      ),
    ).toMatch(/permission denied/);
    expect(await run((tx) => tx.delete(publicNotices).where(where))).toMatch(/permission denied/);
    const cancellation = {
      cancelledAt: new Date(),
      cancelledBy: a.teacher.id,
      cancellationReason: 'Pubblicato per errore',
    };
    expect(await run((tx) => tx.update(publicNotices).set(cancellation).where(where))).toBe(
      'no error',
    );
    expect(
      await run((tx) =>
        tx.update(publicNotices).set({ cancellationReason: 'Altro motivo' }).where(where),
      ),
    ).toMatch(/already cancelled/);
    // The annulled number stays taken; its document can no longer be attached.
    expect(await run((tx) => tx.insert(publicNotices).values(notice(2)))).toMatch(
      /albo number out of sequence/,
    );
    expect(await run((tx) => tx.insert(attachments).values(file('public_notice', row.id)))).toMatch(
      /not the published document/,
    );
  });

  it('attaches to an act one file, its published document, never withdrawn', async () => {
    const row = notice(3);
    await run((tx) => tx.insert(publicNotices).values(row));
    expect(
      await run((tx) =>
        tx.insert(attachments).values(file('public_notice', row.id, 'e'.repeat(64))),
      ),
    ).toMatch(/not the published document/);
    const ok = file('public_notice', row.id);
    expect(await run((tx) => tx.insert(attachments).values(ok))).toBe('no error');
    expect(await run((tx) => tx.insert(attachments).values(file('public_notice', row.id)))).toMatch(
      /already has its document/,
    );
    expect(
      await run((tx) =>
        tx
          .update(attachments)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'Errore' })
          .where(eq(attachments.id, ok.id)),
      ),
    ).toMatch(/not withdrawn/);
  });

  it('keeps sections as a tree of paths and contents never edited', async () => {
    const section = {
      schoolId: a.school.id,
      title: 'Sezione',
      position: 2,
      createdBy: a.teacher.id,
    };
    expect(
      await run((tx) =>
        tx
          .insert(transparencySections)
          .values({ ...section, id: newId('transparencySection'), slug: 'bilanci/preventivo' }),
      ),
    ).toMatch(/transparency_sections_parent_check/);
    expect(
      await run((tx) =>
        tx
          .insert(transparencySections)
          .values({ ...section, id: newId('transparencySection'), slug: 'Bilanci' }),
      ),
    ).toMatch(/transparency_sections_slug_check/);
    expect(
      await run((tx) =>
        tx
          .insert(transparencySections)
          .values({ ...section, id: newId('transparencySection'), slug: 'bilanci' }),
      ),
    ).toMatch(/transparency_sections_slug_unique/);
    const item = {
      id: newId('transparencyItem'),
      schoolId: a.school.id,
      sectionId,
      title: 'Programma annuale 2026',
      url: 'https://example.test/programma',
      publishedBy: a.teacher.id,
    };
    expect(
      await run((tx) =>
        tx
          .insert(transparencyItems)
          .values({ ...item, id: newId('transparencyItem'), url: 'javascript:alert(1)' }),
      ),
    ).toMatch(/transparency_items_url_check/);
    expect(await run((tx) => tx.insert(transparencyItems).values(item))).toBe('no error');
    const where = eq(transparencyItems.id, item.id);
    expect(
      await run((tx) => tx.update(transparencyItems).set({ title: 'Altro' }).where(where)),
    ).toMatch(/permission denied/);
    expect(await run((tx) => tx.delete(transparencyItems).where(where))).toMatch(
      /permission denied/,
    );
    expect(
      await run((tx) => tx.insert(attachments).values(file('transparency_item', item.id))),
    ).toBe('no error');
    await run((tx) =>
      tx
        .update(transparencyItems)
        .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'Vecchio' })
        .where(where),
    );
    expect(
      await run((tx) => tx.insert(attachments).values(file('transparency_item', item.id))),
    ).toMatch(/not a published content/);
  });

  it('finds a school by its code for the public pages, and nothing more', async () => {
    const found = await dbs.app.db.execute(
      sql`select * from registro_public_school(${a.school.ministryCode})`,
    );
    expect(found.rows).toEqual([{ school_id: a.school.id, school_name: 'Istituto A' }]);
    const none = await dbs.app.db.execute(sql`select * from registro_public_school('NOPE')`);
    expect(none.rows).toEqual([]);
  });

  it("stays in its school: no content in another school's section, none seen", async () => {
    expect(
      await databaseErrorOf(
        withTenant(dbs.app.db, b.school.id, (tx) =>
          tx.insert(transparencyItems).values({
            id: newId('transparencyItem'),
            schoolId: b.school.id,
            sectionId,
            title: 'Bilancio',
            publishedBy: b.teacher.id,
          }),
        ),
      ),
    ).toMatch(/transparency_items_section_fk/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(publicNotices));
    expect(seen).toHaveLength(0);
  });
});
