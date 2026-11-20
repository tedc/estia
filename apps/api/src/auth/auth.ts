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
import { genericOAuth } from 'better-auth/plugins/generic-oauth';
import type { JsonLogger } from '../common/logger';
import type { AppConfig } from '../config';
import { matchIdentity } from './identity';
import { databaseRateLimitStorage } from './rate-limit-storage';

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
    // A session lasts SESSION_MAX_HOURS from the sign-in, used or not, and never stretches with
    // use (SEC-5): the absolute limit. The inactivity that closes it sooner is the school's
    // choice, checked by SchoolContextGuard, which also keeps `updatedAt` as the last use.
    session: {
      additionalFields: { signInMethod: { type: 'string', required: true, input: false } },
      expiresIn: config.SESSION_MAX_HOURS * 3600,
      disableSessionRefresh: true,
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      // The link to choose a password, single use: the worker sends it (an invitation); the API
      // itself sends nothing, so asking a reset from outside reveals nothing.
      resetPasswordTokenExpiresIn: PASSWORD_LINK_SECONDS,
      // A new password closes every session already open, on every device (SEC-5).
      revokeSessionsOnPasswordReset: true,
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
    // The limit per address, on in every environment, in the database so every instance shares
    // it (SEC-3). Wide enough for a whole school behind one NAT: the counter per account
    // (src/auth/lockout.ts) stops guessing one person's password from many addresses.
    rateLimit: {
      enabled: true,
      window: 60,
      max: 300,
      customStorage: databaseRateLimitStorage(authDb),
      customRules: {
        '/sign-in/email': { window: 60, max: config.SIGN_IN_RATE_LIMIT },
        '/sign-in/social': { window: 60, max: config.SIGN_IN_RATE_LIMIT },
        '/request-password-reset': { window: 15 * 60, max: 20 },
        // Choosing the password from the link: the whole staff may do it from the school's one
        // address on the day of the invitations; the single-use token is the secret.
        '/reset-password': { window: 60, max: config.SIGN_IN_RATE_LIMIT },
      },
    },
    advanced: {
      // The bridge (src/auth/routes.ts) writes here only the address Fastify trusts.
      ipAddress: { ipAddressHeaders: ['x-forwarded-for'], ipv6Subnet: 64 },
      // In production the cookie is Secure whatever the address says (SEC-17).
      useSecureCookies: config.NODE_ENV === 'production',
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
        },
      },
    },
    plugins: oidcProviders(config, authDb),
  });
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
      // The ID token is verified with the keys of the provider, never decoded on trust (SEC-17).
      requireIdTokenVerification: true,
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
