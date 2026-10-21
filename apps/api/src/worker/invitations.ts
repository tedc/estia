import type { Database } from '@registro/db';
import { users } from '@registro/db';
import { eq } from 'drizzle-orm';
import { createAuth } from '../auth/auth';
import type { AppConfig } from '../config';

/**
 * Makes the link of an invitation when it is sent, never before: the outbox carries only who is
 * invited, the single-use token is created by Better Auth at delivery and lasts three days.
 */
export function invitationIssuer(config: AppConfig, authDb: Database) {
  const links = new Map<string, string>();
  const auth = createAuth(config, authDb, undefined, {
    onPasswordLink: async (user, url) => {
      links.set(user.id, url);
    },
  });
  return async (userId: string): Promise<string> => {
    const [user] = await authDb
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, userId));
    if (!user) throw new Error('invited user not found');
    await auth.api.requestPasswordReset({
      body: { email: user.email, redirectTo: `${config.WEB_ORIGIN}/scegli-password` },
    });
    const url = links.get(userId);
    links.delete(userId);
    if (!url) throw new Error('no invitation link');
    return url;
  };
}
