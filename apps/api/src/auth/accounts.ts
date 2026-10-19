import { authAccounts, type Database, users } from '@registro/db';
import { type Id, newId } from '@registro/domain';
import { hashPassword } from 'better-auth/crypto';

export interface NewPasswordUser {
  email: string;
  displayName: string;
  password: string;
  taxCode?: string;
}

/**
 * Creates a person who signs in with a password (staff, by default policy). Self sign-up is off,
 * so this is how a school adds people; runs on the `registro_auth` connection.
 */
export async function createPasswordUser(
  authDb: Database,
  input: NewPasswordUser,
): Promise<Id<'user'>> {
  const userId = newId('user');
  const passwordHash = await hashPassword(input.password);
  await authDb.transaction(async (tx) => {
    await tx.insert(users).values({
      id: userId,
      email: input.email.toLowerCase(),
      displayName: input.displayName,
      taxCode: input.taxCode ?? null,
    });
    await tx.insert(authAccounts).values({
      id: newId('authAccount'),
      userId,
      // Better Auth's email-and-password provider: one "credential" account per user.
      providerId: 'credential',
      accountId: userId,
      password: passwordHash,
    });
  });
  return userId;
}
