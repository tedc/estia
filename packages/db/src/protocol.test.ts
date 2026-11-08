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
import { attachments, protocolClasses, protocolEntries } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('protocol register', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
  const titleId = newId('protocolClass');
  const classId = newId('protocolClass');
  const sha = 'b'.repeat(64);
  const entry = (number: number) => ({
    id: newId('protocolEntry'),
    schoolId: a.school.id,
    year: 2026,
    number,
    registeredAt: new Date('2026-10-21T08:00:00Z'),
    registeredBy: a.teacher.id,
    direction: 'incoming' as const,
    correspondent: 'Ufficio scolastico regionale',
    subject: 'Nota sugli organici',
    classId,
    documentSha256: sha,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    await run(async (tx) => {
      await tx.insert(protocolClasses).values([
        {
          id: titleId,
          schoolId: a.school.id,
          code: 'VII',
          title: 'Personale',
          createdBy: a.teacher.id,
        },
        {
          id: classId,
          schoolId: a.school.id,
          code: 'VII.1',
          title: 'Organici',
          parentId: titleId,
          createdBy: a.teacher.id,
        },
      ]);
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('wants titolario codes with their parent, one active class per code', async () => {
    const klass = { schoolId: a.school.id, title: 'Assenze', createdBy: a.teacher.id };
    expect(
      await run((tx) =>
        tx.insert(protocolClasses).values({ ...klass, id: newId('protocolClass'), code: 'VII.4' }),
      ),
    ).toMatch(/protocol_classes_parent_check/);
    expect(
      await run((tx) =>
        tx
          .insert(protocolClasses)
          .values({ ...klass, id: newId('protocolClass'), code: 'vii', parentId: null }),
      ),
    ).toMatch(/protocol_classes_code_check/);
    expect(
      await run((tx) =>
        tx
          .insert(protocolClasses)
          .values({ ...klass, id: newId('protocolClass'), code: 'VII.1', parentId: titleId }),
      ),
    ).toMatch(/protocol_classes_code_unique/);
  });

  it('numbers each year from 1 without holes nor duplicates', async () => {
    expect(await run((tx) => tx.insert(protocolEntries).values(entry(2)))).toMatch(
      /protocol number out of sequence/,
    );
    expect(await run((tx) => tx.insert(protocolEntries).values(entry(1)))).toBe('no error');
    expect(await run((tx) => tx.insert(protocolEntries).values(entry(1)))).toMatch(
      /protocol number out of sequence/,
    );
    expect(await run((tx) => tx.insert(protocolEntries).values(entry(2)))).toBe('no error');
    // The year is the calendar year of the registration, in Italy.
    expect(
      await run((tx) =>
        tx
          .insert(protocolEntries)
          .values({ ...entry(1), year: 2027, registeredAt: new Date('2026-12-31T23:30:00Z') }),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .insert(protocolEntries)
          .values({ ...entry(3), registeredAt: new Date('2026-12-31T23:30:00Z') }),
      ),
    ).toMatch(/protocol_entries_year_check/);
    expect(
      await run((tx) =>
        tx
          .insert(protocolEntries)
          .values({ ...entry(3), direction: 'outgoing', senderDate: '2026-10-20' }),
      ),
    ).toMatch(/protocol_entries_sender_check/);
  });

  it('keeps the codes of its segnatura, all three or none, never changed (PROT-7)', async () => {
    const next2027 = {
      ...entry(2),
      year: 2027,
      registeredAt: new Date('2027-01-02T08:00:00Z'),
    };
    expect(
      await run((tx) =>
        tx.insert(protocolEntries).values({ ...next2027, segnaturaIpaCode: 'istsc_x' }),
      ),
    ).toMatch(/protocol_entries_segnatura_check/);
    expect(
      await run((tx) =>
        tx.insert(protocolEntries).values({
          ...next2027,
          segnaturaIpaCode: 'istsc_x',
          segnaturaAooCode: 'aoo',
          segnaturaRegisterCode: 'REG',
        }),
      ),
    ).toMatch(/protocol_entries_segnatura_check/);
    const row = {
      ...next2027,
      segnaturaIpaCode: 'istsc_x',
      segnaturaAooCode: 'AOO',
      segnaturaRegisterCode: 'REG',
    };
    expect(await run((tx) => tx.insert(protocolEntries).values(row))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(protocolEntries)
          .set({ segnaturaRegisterCode: 'ALTRO' })
          .where(eq(protocolEntries.id, row.id)),
      ),
    ).toMatch(/permission denied/);
  });

  it('is never changed nor deleted, only annulled once with an authorisation', async () => {
    const row = entry(3);
    expect(await run((tx) => tx.insert(protocolEntries).values(row))).toBe('no error');
    const where = eq(protocolEntries.id, row.id);
    expect(
      await run((tx) => tx.update(protocolEntries).set({ subject: 'Altro' }).where(where)),
    ).toMatch(/permission denied/);
    expect(await run((tx) => tx.update(protocolEntries).set({ number: 9 }).where(where))).toMatch(
      /permission denied/,
    );
    expect(await run((tx) => tx.delete(protocolEntries).where(where))).toMatch(/permission denied/);
    const cancellation = {
      cancelledAt: new Date(),
      cancelledBy: a.teacher.id,
      cancellationReason: 'Registrato due volte',
    };
    expect(await run((tx) => tx.update(protocolEntries).set(cancellation).where(where))).toMatch(
      /protocol_entries_authorization_check/,
    );
    expect(
      await run((tx) =>
        tx
          .update(protocolEntries)
          .set({ ...cancellation, cancellationAuthorization: 'Autorizzazione n. 1' })
          .where(where),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(protocolEntries)
          .set({ cancellationAuthorization: 'Altra autorizzazione' })
          .where(where),
      ),
    ).toMatch(/already cancelled/);
    // The annulled number stays taken.
    expect(await run((tx) => tx.insert(protocolEntries).values(entry(3)))).toMatch(
      /protocol number out of sequence/,
    );
  });

  it('attaches to an entry only its registered document, never withdrawn', async () => {
    const row = entry(4);
    await run((tx) => tx.insert(protocolEntries).values(row));
    const file = (sha256: string) => ({
      id: newId('attachment'),
      schoolId: a.school.id,
      ownerKind: 'protocol_entry' as const,
      ownerId: row.id,
      filename: 'nota.pdf',
      contentType: 'application/pdf',
      sizeBytes: 10,
      sha256,
      storageKey: `${a.school.id}/${newId('attachment')}`,
      uploadedBy: a.teacher.id,
    });
    expect(await run((tx) => tx.insert(attachments).values(file('c'.repeat(64))))).toMatch(
      /not the registered document/,
    );
    const ok = file(sha);
    expect(await run((tx) => tx.insert(attachments).values(ok))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(attachments)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'Errore' })
          .where(eq(attachments.id, ok.id)),
      ),
    ).toMatch(/not withdrawn/);
  });

  it("stays in its school: no entry on another school's class, none seen", async () => {
    expect(
      await databaseErrorOf(
        withTenant(dbs.app.db, b.school.id, (tx) =>
          tx
            .insert(protocolEntries)
            .values({ ...entry(1), schoolId: b.school.id, registeredBy: b.teacher.id }),
        ),
      ),
    ).toMatch(/protocol_entries_class_fk/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(protocolEntries),
    );
    expect(seen).toHaveLength(0);
  });
});
