import { authAccounts, authSessions, authVerifications, type Database, users } from '@registro/db';
import {
  type IdEntity,
  isSignInMethod,
  newId,
  normalizeTaxCode,
  type SignInMethod,
} from '@registro/domain';
import { APIError, betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthMiddleware, isAPIError } from 'better-auth/api';
import { genericOAuth } from 'better-auth/plugins/generic-oauth';
import type { JsonLogger } from '../common/logger';
import type { AppConfig } from '../config';
import { accessRecorder, clientIpOf } from './access-log';
import { matchIdentity } from './identity';

export const AUTH_BASE_PATH = '/api/auth';
const MIN_PASSWORD_LENGTH = 12;

const ID_ENTITY_BY_MODEL: Record<string, IdEntity> = {
  user: 'user',
  session: 'authSession',
  account: 'authAccount',
  verification: 'authVerification',
};

// Claim names under which iam-proxy-italia may expose the codice fiscale; to be confirmed against
// the proxy's attribute mapping before going live (docs/auth.md).
const TAX_CODE_CLAIMS = [
  'fiscal_number',
  'fiscalNumber',
  'https://attributes.eid.gov.it/fiscal_number',
];

export type Auth = ReturnType<typeof createAuth>;

/**
 * Better Auth on the `registro_auth` connection: sign-in happens before a school is known, so it
 * never touches school data. Self sign-up is off: people are added by their school.
 */
/** What the worker does with a password link Better Auth makes (the invitation of a new person). */
export interface AuthHooks {
  onPasswordLink?: (user: { id: string; email: string }, url: string) => Promise<void>;
}

/** An invitation or a reset link lasts three days, then a new one is asked. */
const PASSWORD_LINK_SECONDS = 3 * 24 * 3600;

export function createAuth(
  config: AppConfig,
  authDb: Database,
  logger?: JsonLogger,
  hooks: AuthHooks = {},
) {
  const access = accessRecorder(authDb, config.AUTH_SECRET, logger);
  // The person whose reset link is being spent: the verification is gone after the reset.
  const resetting = new Map<string, string>();
  return betterAuth({
    // The library's messages only, never its arguments (queries, users, tokens).
    logger: {
      log: (level, message) =>
        logger?.write(level === 'debug' ? 'debug' : level, message, { context: 'auth' }),
    },
    baseURL: config.PUBLIC_API_URL,
    basePath: AUTH_BASE_PATH,
    secret: config.AUTH_SECRET,
    trustedOrigins: [config.WEB_ORIGIN],
    database: drizzleAdapter(authDb, {
      provider: 'pg',
      schema: {
        user: users,
        session: authSessions,
        account: authAccounts,
        verification: authVerifications,
      },
    }),
    user: {
      fields: { name: 'displayName' },
      additionalFields: { taxCode: { type: 'string', required: false, input: false } },
    },
    session: {
      additionalFields: { signInMethod: { type: 'string', required: true, input: false } },
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      // The link to choose a password, single use: the worker sends it (an invitation); the API
      // itself sends nothing, so asking a reset from outside reveals nothing.
      resetPasswordTokenExpiresIn: PASSWORD_LINK_SECONDS,
      sendResetPassword: async ({ user, url }) => {
        await hooks.onPasswordLink?.({ id: user.id, email: user.email }, url);
      },
    },
    account: {
      // SPID and CIE identities are verified by the State: link them to the person the school
      // registered with the same email. The schools register people without verifying their
      // email (SPID and CIE are the verification), so the local email is not required verified:
      // the match is by codice fiscale (src/auth/identity.ts).
      accountLinking: {
        enabled: true,
        trustedProviders: ['spid', 'cie'],
        requireLocalEmailVerified: false,
      },
    },
    advanced: {
      database: {
        generateId: ({ model }) => newId(ID_ENTITY_BY_MODEL[model] ?? 'authVerification'),
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session, context) => ({
            data: { ...session, signInMethod: signInMethodOf(context) },
          }),
          // Every session opened is an access (SEC-11): password, SPID or CIE.
          after: async (session, context) => {
            await access.record({
              event: 'sign_in',
              userId: session.userId,
              method: methodOf(session.signInMethod),
              ipAddress: clientIpOf(context),
            });
          },
        },
        delete: {
          // Closed by the person (sign-out, revoking a session); not the expiry of an old one.
          after: async (session, context) => {
            const path = context?.path ?? '';
            if (path !== '/sign-out' && !path.startsWith('/revoke')) return;
            await access.record({
              event: 'sign_out',
              userId: session.userId,
              method: methodOf(session.signInMethod),
              ipAddress: clientIpOf(context),
            });
          },
        },
      },
      account: {
        create: {
          // A SPID or CIE identity tied to a person the school registered.
          after: async (account, context) => {
            if (account.providerId !== 'spid' && account.providerId !== 'cie') return;
            await access.record({
              event: 'identity_linked',
              userId: account.userId,
              method: account.providerId,
              ipAddress: clientIpOf(context),
            });
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/reset-password') return;
        const token = ctx.body?.token ?? ctx.query?.token;
        if (typeof token !== 'string') return;
        const found = await ctx.context.internalAdapter.findVerificationValue(
          `reset-password:${token}`,
        );
        if (found?.value) resetting.set(token, found.value);
      }),
      // What the database hooks do not see: refusals, and the password chosen or asked.
      after: createAuthMiddleware(async (ctx) => {
        const failed = isAPIError(ctx.context.returned);
        const ipAddress = clientIpOf(ctx);
        if (ctx.path === '/sign-in/email' && failed) {
          await access.record({
            event: 'sign_in_failed',
            userId: await access.userIdOf(ctx.body?.email),
            method: 'password',
            email: typeof ctx.body?.email === 'string' ? ctx.body.email : null,
            ipAddress,
          });
        } else if (ctx.path.includes('/callback/') && !ctx.context.newSession) {
          const provider = ctx.params?.id ?? ctx.params?.providerId;
          await access.record({
            event: 'sign_in_failed',
            userId: null,
            method: provider === 'spid' || provider === 'cie' ? provider : null,
            ipAddress,
          });
        } else if (ctx.path === '/reset-password') {
          const token = ctx.body?.token ?? ctx.query?.token;
          const userId = typeof token === 'string' ? resetting.get(token) : undefined;
          if (typeof token === 'string') resetting.delete(token);
          if (!failed && userId)
            await access.record({ event: 'password_set', userId, method: 'password', ipAddress });
        } else if (ctx.path === '/change-password' && !failed) {
          const userId = ctx.context.session?.user.id ?? null;
          await access.record({ event: 'password_set', userId, method: 'password', ipAddress });
        } else if (ctx.path === '/request-password-reset') {
          await access.record({
            event: 'password_link_requested',
            userId: await access.userIdOf(ctx.body?.email),
            method: 'password',
            email: typeof ctx.body?.email === 'string' ? ctx.body.email : null,
            ipAddress,
          });
        }
      }),
    },
    plugins: oidcProviders(config, authDb),
  });
}

function methodOf(value: unknown): SignInMethod | null {
  return isSignInMethod(value) ? value : null;
}

/** Which method produced this session; anything unknown is refused rather than guessed. */
function signInMethodOf(
  context: { path?: string; params?: Record<string, unknown> } | null,
): SignInMethod {
  if (context?.path === '/sign-in/email') return 'password';
  const providerId = context?.params?.id;
  if (isSignInMethod(providerId) && providerId !== 'password') return providerId;
  throw new Error(`Cannot tell the sign-in method of ${context?.path ?? 'an internal call'}`);
}

function oidcProviders(config: AppConfig, authDb: Database) {
  const providers = [];
  for (const id of ['spid', 'cie'] as const) {
    const prefix = id.toUpperCase() as 'SPID' | 'CIE';
    const discoveryUrl = config[`${prefix}_OIDC_DISCOVERY_URL`];
    const clientId = config[`${prefix}_OIDC_CLIENT_ID`];
    const clientSecret = config[`${prefix}_OIDC_CLIENT_SECRET`];
    if (!discoveryUrl || !clientId || !clientSecret) continue;
    providers.push({
      providerId: id,
      discoveryUrl,
      clientId,
      clientSecret,
      scopes: ['openid', 'profile', 'email'],
      pkce: true,
      // Only people the schools registered sign in: never a new user from an identity.
      disableSignUp: true,
      // The identity is matched by codice fiscale first (src/auth/identity.ts); the email it
      // returns is the registered person's, so Better Auth links the account to them.
      mapProfileToUser: async (profile: Record<string, unknown>) => {
        const taxCode = taxCodeFromClaims(profile);
        const claimed = typeof profile.email === 'string' ? profile.email : null;
        const match = await matchIdentity(authDb, { taxCode, email: claimed });
        if (!match.ok) throw new APIError('UNAUTHORIZED', { message: match.reason });
        return {
          email: match.email,
          displayName: [profile.given_name, profile.family_name].filter(Boolean).join(' '),
          emailVerified: true,
          taxCode,
        };
      },
    });
  }
  return providers.length > 0 ? [genericOAuth({ config: providers })] : [];
}

export function taxCodeFromClaims(profile: Record<string, unknown>): string | null {
  for (const claim of TAX_CODE_CLAIMS) {
    const code = normalizeTaxCode(profile[claim]);
    if (code) return code;
  }
  return null;
}
