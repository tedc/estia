import { randomInt } from 'node:crypto';
import { authAccounts, createDatabase, type DatabaseHandle, users } from '@registro/db';
import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { matchIdentity } from './identity';

const AUTH_URL = process.env.TEST_AUTH_DATABASE_URL;
const OWNER_URL = process.env.TEST_MIGRATION_DATABASE_URL;

/** A SPID or CIE identity finds the person the school registered by codice fiscale only (SEC-1). */
describe.skipIf(!AUTH_URL || !OWNER_URL)('matching an identity to a registered person', () => {
  let owner: DatabaseHandle;
  let auth: DatabaseHandle;
  // Unique per run: other suites register people with a codice fiscale too.
  const code = (name: string) => `${name}${randomInt(10, 99)}A41H${randomInt(100, 999)}Z`;
  const mother = {
    id: newId('user'),
    email: `${newId('user')}@example.test`,
    taxCode: code('VRDLRA'),
  };
  const father = { id: newId('user'), email: `${newId('user')}@example.test`, taxCode: null };
  const legacy = { id: newId('user'), email: `${newId('user')}@example.test`, taxCode: null };
  const legacySubject = `sub-${newId('user')}`;

  beforeAll(async () => {
    owner = createDatabase(OWNER_URL as string);
    auth = createDatabase(AUTH_URL as string);
    await owner.db.insert(users).values([
      { ...mother, displayName: 'Laura Verdi' },
      { ...father, displayName: 'Paolo Verdi' },
      { ...legacy, displayName: 'Anna Neri' },
    ]);
    // A SPID link made before SEC-1, when the email alone linked it and no code was saved.
    await owner.db.insert(authAccounts).values({
      id: newId('authAccount'),
      userId: legacy.id,
      providerId: 'spid',
      accountId: legacySubject,
    });
  });

  afterAll(async () => {
    await Promise.all([owner?.close(), auth?.close()]);
  });

  it('finds the person by codice fiscale even with another email', async () => {
    expect(
      await matchIdentity(auth.db, {
        taxCode: mother.taxCode,
        email: 'laura.privata@example.test',
      }),
    ).toEqual({ ok: true, email: mother.email, userId: mother.id, taxCodeBound: false });
  });

  it('never links in silence a person registered by email only (a shared mailbox)', async () => {
    expect(
      await matchIdentity(auth.db, {
        taxCode: code('VRDPLA'),
        email: father.email,
        providerId: 'spid',
        accountId: `sub-${newId('user')}`,
      }),
    ).toEqual({ ok: false, reason: 'tax_code_not_registered' });
    const [after] = await auth.db.select().from(users).where(eq(users.id, father.id));
    expect(after?.taxCode).toBeNull();
  });

  it('refuses an identity without a codice fiscale', async () => {
    expect(await matchIdentity(auth.db, { taxCode: null, email: mother.email })).toEqual({
      ok: false,
      reason: 'tax_code_missing',
    });
  });

  it('gives no access to an unknown person, nor to a codice fiscale that contradicts the email', async () => {
    expect(
      await matchIdentity(auth.db, {
        taxCode: code('SCNSCN'),
        email: 'sconosciuto@example.test',
      }),
    ).toEqual({ ok: false, reason: 'unknown_person' });
    // Someone else's SPID claiming the mother's email: refused, not linked to her.
    expect(await matchIdentity(auth.db, { taxCode: code('SCNSCN'), email: mother.email })).toEqual({
      ok: false,
      reason: 'tax_code_mismatch',
    });
  });

  it('binds the codice fiscale of a link made before, then refuses any other', async () => {
    const legacyCode = code('NRANNA');
    expect(
      await matchIdentity(auth.db, {
        taxCode: legacyCode,
        email: legacy.email,
        providerId: 'spid',
        accountId: legacySubject,
      }),
    ).toEqual({ ok: true, email: legacy.email, userId: legacy.id, taxCodeBound: true });
    const [after] = await auth.db.select().from(users).where(eq(users.id, legacy.id));
    expect(after?.taxCode).toBe(legacyCode);
    // Another identity with the same email and the same subject but another code: refused.
    expect(
      await matchIdentity(auth.db, {
        taxCode: code('SCNSCN'),
        email: legacy.email,
        providerId: 'spid',
        accountId: legacySubject,
      }),
    ).toEqual({ ok: false, reason: 'tax_code_mismatch' });
  });
});
