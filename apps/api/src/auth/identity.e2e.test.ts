import { createDatabase, type DatabaseHandle, users } from '@registro/db';
import { newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { matchIdentity } from './identity';

const AUTH_URL = process.env.TEST_AUTH_DATABASE_URL;
const OWNER_URL = process.env.TEST_MIGRATION_DATABASE_URL;

/** A SPID or CIE identity finds the person the school registered, by codice fiscale first. */
describe.skipIf(!AUTH_URL || !OWNER_URL)('matching an identity to a registered person', () => {
  let owner: DatabaseHandle;
  let auth: DatabaseHandle;
  const mother = {
    id: newId('user'),
    email: `${newId('user')}@example.test`,
    taxCode: 'VRDLRA75A41H501Z',
  };
  const father = { id: newId('user'), email: `${newId('user')}@example.test`, taxCode: null };

  beforeAll(async () => {
    owner = createDatabase(OWNER_URL as string);
    auth = createDatabase(AUTH_URL as string);
    await owner.db.insert(users).values([
      { ...mother, displayName: 'Laura Verdi' },
      { ...father, displayName: 'Paolo Verdi' },
    ]);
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
    ).toEqual({ ok: true, email: mother.email, userId: mother.id });
  });

  it('falls back to the email of a person registered without a codice fiscale', async () => {
    expect(
      await matchIdentity(auth.db, { taxCode: 'VRDPLA70A01H501Q', email: father.email }),
    ).toEqual({ ok: true, email: father.email, userId: father.id });
  });

  it('gives no access to an unknown person, nor to a codice fiscale that contradicts the email', async () => {
    expect(
      await matchIdentity(auth.db, {
        taxCode: 'SCNSCN80A01H501X',
        email: 'sconosciuto@example.test',
      }),
    ).toEqual({ ok: false, reason: 'unknown_person' });
    // Someone else's SPID claiming the mother's email: refused, not linked to her.
    expect(
      await matchIdentity(auth.db, { taxCode: 'SCNSCN80A01H501X', email: mother.email }),
    ).toEqual({ ok: false, reason: 'tax_code_mismatch' });
  });
});
