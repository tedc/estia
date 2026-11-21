import {
  authAccounts,
  authSessions,
  authTwoFactors,
  authVerifications,
  type Database,
  users,
} from '@registro/db';
import {
  hasSecondFactor,
  type IdEntity,
  isSecondFactor,
  isSignInMethod,
  newId,
  normalizeTaxCode,
  type SecondFactor,
  type SecondFactorChange,
  type SignInMethod,
  secondFactorChangeRefusal,
} from '@registro/domain';
import { APIError, betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthMiddleware, getSessionFromCtx, isAPIError } from 'better-auth/api';
import { verifyPassword } from 'better-auth/crypto';
import { genericOAuth } from 'better-auth/plugins/generic-oauth';
import { twoFactor } from 'better-auth/plugins/two-factor';
import { and, eq, gt, isNotNull } from 'drizzle-orm';
import type { JsonLogger } from '../common/logger';
import type { AppConfig } from '../config';
import { accessRecorder, clientIpOf } from './access-log';
import { matchIdentity } from './identity';
import { databaseRateLimitStorage } from './rate-limit-storage';

export const AUTH_BASE_PATH = '/api/auth';
const MIN_PASSWORD_LENGTH = 12;

/** The name an authenticator app shows next to the six digits. */
export const TOTP_ISSUER = 'Estia registro';

const ID_ENTITY_BY_MODEL: Record<string, IdEntity> = {
  user: 'user',
  session: 'authSession',
  account: 'authAccount',
  verification: 'authVerification',
  twoFactor: 'authTwoFactor',
};

// Claim names under which iam-proxy-italia may expose the codice fiscale; to be confirmed against
// the proxy's attribute mapping before going live (docs/auth.md).
const TAX_CODE_CLAIMS = [
  'fiscal_number',
  'fiscalNumber',
  'https://attributes.eid.gov.it/fiscal_number',
];

const IDENTITY_PROVIDERS: readonly string[] = ['spid', 'cie'];

export type Auth = ReturnType<typeof createAuth>;

/**
 * Something that happened to a person's sign-in, for `audit_log` of every school they belong to
 * (the sign-in itself knows no school): an identity linked, a password chosen, a second factor
 * turned on or off, a recovery code used. Never a secret, a code or a codice fiscale.
 */
export interface AuthEvent {
  userId: string;
  action:
    | 'identity.link'
    | 'identity.unlink'
    | 'identity.tax_code_bind'
    | 'password.set'
    | 'second_factor.enable'
    | 'second_factor.disable'
    | 'second_factor.backup_code_use'
    | 'second_factor.backup_codes_regenerate';
  details?: Record<string, unknown>;
}

/** What the API and the worker do with what sign-in produces. */
export interface AuthHooks {
  /** What the worker does with a password link Better Auth makes (the invitation of a person). */
  onPasswordLink?: (user: { id: string; email: string }, url: string) => Promise<void>;
  /** Writes the event in `audit_log` (src/auth/auth-audit.ts); a failure never blocks sign-in. */
  onAuthEvent?: (event: AuthEvent) => Promise<void>;
}

/** An invitation or a reset link lasts three days, then a new one is asked. */
const PASSWORD_LINK_SECONDS = 3 * 24 * 3600;

/** The code that tells the web app a password was invalidated (SEC-2): a new invitation is due. */
export const PASSWORD_RESET_REQUIRED = 'PASSWORD_RESET_REQUIRED';

/**
 * The codes that tell a client why a session may not change the second factor (SEC-4,
 * `secondFactorChangeRefusal`): a new link by email is due, or a sign-in with the code.
 */
export const SECOND_FACTOR_REFUSAL_CODES = {
  enrollment_link_required: 'SECOND_FACTOR_ENROLLMENT_LINK_REQUIRED',
  second_factor_session_required: 'SECOND_FACTOR_SESSION_REQUIRED',
} as const;

/**
 * The mark, in `auth_verifications`, that the person just chose their password from a link sent
 * to their email: for as long as the link would last, a session with that password may set up
 * the first authenticator app (SEC-4). Not a secret: it only says when, and it is per person.
 */
export const ENROLLMENT_LINK_PREFIX = 'second-factor-enrollment-';

/** The endpoints that set up, read or turn off the second factor, and what each one does. */
const SECOND_FACTOR_CHANGES: Record<string, SecondFactorChange> = {
  '/two-factor/enable': 'enable',
  '/two-factor/disable': 'manage',
  '/two-factor/get-totp-uri': 'manage',
  '/two-factor/generate-backup-codes': 'manage',
};

/**
 * Better Auth on the `registro_auth` connection: sign-in happens before a school is known, so it
 * never touches school data. Self sign-up is off: people are added by their school.
 */
export function createAuth(
  config: AppConfig,
  authDb: Database,
  logger?: JsonLogger,
  hooks: AuthHooks = {},
) {
  const record = async (event: AuthEvent) => {
    try {
      await hooks.onAuthEvent?.(event);
    } catch (error) {
      logger?.write('error', 'auth event not recorded', {
        context: 'auth',
        action: event.action,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };
  const access = accessRecorder(authDb, config.AUTH_SECRET, logger);
  // The person whose reset link is being spent: the verification is gone after the reset.
  const resetting = new Map<string, string>();
  return betterAuth({
    appName: TOTP_ISSUER,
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
        twoFactor: authTwoFactors,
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
      additionalFields: {
        signInMethod: { type: 'string', required: true, input: false },
        secondFactor: { type: 'string', required: false, input: false },
      },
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
      // The person chose the password: a password someone else had chosen no longer counts.
      onPasswordReset: async ({ user }) => {
        await clearInvalidatedPassword(authDb, user.id);
        // The link came by email: the person owns the mailbox, so the first authenticator app
        // may be set up with this password for as long as the link would have lasted.
        await authDb
          .delete(authVerifications)
          .where(eq(authVerifications.identifier, `${ENROLLMENT_LINK_PREFIX}${user.id}`));
        await authDb.insert(authVerifications).values({
          id: newId('authVerification'),
          identifier: `${ENROLLMENT_LINK_PREFIX}${user.id}`,
          value: user.id,
          expiresAt: new Date(Date.now() + PASSWORD_LINK_SECONDS * 1000),
        });
        await record({ userId: user.id, action: 'password.set' });
      },
    },
    account: {
      // SPID and CIE identities are verified by the State: they are linked to the person whose
      // codice fiscale they carry (src/auth/identity.ts), whose email `mapProfileToUser` returns.
      // The schools register people without verifying their email, so the local email is not
      // required verified: the codice fiscale decides, never the email alone.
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
        // The second factor: the plugin's own rule (3 every 10 seconds per address and path) would
        // stop the office staff typing their codes together from the school's one address.
        '/two-factor/*': { window: 60, max: config.SIGN_IN_RATE_LIMIT },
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
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // The person whose reset link is being spent, for access_log (SEC-11).
        const token = ctx.body?.token ?? ctx.query?.token;
        if (ctx.path === '/reset-password' && typeof token === 'string') {
          const found = await ctx.context.internalAdapter.findVerificationValue(
            `reset-password:${token}`,
          );
          if (found?.value) resetting.set(token, found.value);
        }
        if (ctx.path === '/sign-in/email') await refuseInvalidatedPassword(authDb, ctx.body);
        const change = SECOND_FACTOR_CHANGES[ctx.path];
        if (change)
          await refuseWeakSecondFactorChange(authDb, change, await getSessionFromCtx(ctx));
        // No «trust this device»: school computers are shared (LIM, laboratories, the office).
        if (SECOND_FACTOR_PATHS.has(ctx.path) && ctx.body?.trustDevice)
          return { context: { body: { ...ctx.body, trustDevice: false } } };
      }),
      after: createAuthMiddleware(async (ctx) => {
        // What the database hooks do not see (SEC-11): refusals, the password chosen or asked.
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
        } else if (SECOND_FACTOR_PATHS.has(ctx.path) && failed) {
          // A wrong code after the right password: the body has no email, the person is the one
          // the challenge cookie names. A wrong code while turning the app on is no sign-in.
          if (!(await getSessionFromCtx(ctx)))
            await access.record({
              event: 'sign_in_failed',
              userId: await pendingSecondFactorUser(ctx),
              method: 'password',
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
        if (ctx.context.returned instanceof Error) return;
        // A password changed by the person (from a SPID or CIE session, typing the old one): a
        // password an office had chosen is theirs no more, so its mark goes (SEC-2).
        if (ctx.path === '/change-password') {
          const session = await getSessionFromCtx(ctx);
          if (session && (await clearInvalidatedPassword(authDb, session.user.id)))
            await record({ userId: session.user.id, action: 'password.set' });
          return;
        }
        if (ctx.path !== '/two-factor/generate-backup-codes') return;
        const session = await getSessionFromCtx(ctx);
        if (session)
          await record({
            userId: session.user.id,
            action: 'second_factor.backup_codes_regenerate',
          });
      }),
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session, context) => ({
            data: { ...session, ...sessionProof(context, session) },
          }),
          after: async (session, context) => {
            if (context?.path === '/two-factor/verify-backup-code')
              await record({ userId: session.userId, action: 'second_factor.backup_code_use' });
            // Every session opened is an access (SEC-11): password, SPID or CIE. A password sign-in
            // of a person with the app opens no session yet (the plugin drops it): the access is
            // the session the code opens.
            if (context?.path === '/sign-in/email' && (await hasTwoFactor(authDb, session.userId)))
              return;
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
      user: {
        update: {
          after: async (user, context) => {
            const enabled = (user as { twoFactorEnabled?: boolean }).twoFactorEnabled;
            if (context?.path === '/two-factor/verify-totp' && enabled) {
              // The mark of the link is spent: a second app needs a new one.
              await authDb
                .delete(authVerifications)
                .where(eq(authVerifications.identifier, `${ENROLLMENT_LINK_PREFIX}${user.id}`));
              await record({ userId: user.id, action: 'second_factor.enable' });
            }
            if (context?.path === '/two-factor/disable' && enabled === false)
              await record({ userId: user.id, action: 'second_factor.disable' });
          },
        },
      },
      account: {
        create: {
          // One SPID and one CIE identity per person: a new one (another provider, a new
          // subject) replaces the old. It reaches here only with the person's codice fiscale.
          before: async (account) => {
            if (!IDENTITY_PROVIDERS.includes(account.providerId)) return;
            const replaced = await authDb
              .delete(authAccounts)
              .where(
                and(
                  eq(authAccounts.userId, account.userId),
                  eq(authAccounts.providerId, account.providerId),
                ),
              )
              .returning({ id: authAccounts.id });
            if (replaced.length > 0)
              await record({
                userId: account.userId,
                action: 'identity.unlink',
                details: { provider: account.providerId, reason: 'replaced' },
              });
          },
          after: async (account, context) => {
            if (!IDENTITY_PROVIDERS.includes(account.providerId)) return;
            await record({
              userId: account.userId,
              action: 'identity.link',
              details: { provider: account.providerId },
            });
            // A SPID or CIE identity tied to a person the school registered (SEC-11).
            await access.record({
              event: 'identity_linked',
              userId: account.userId,
              method: account.providerId === 'cie' ? 'cie' : 'spid',
              ipAddress: clientIpOf(context),
            });
          },
        },
      },
    },
    plugins: [
      twoFactor({
        issuer: TOTP_ISSUER,
        // Recovery codes encrypted with the auth secret, like the TOTP secret.
        backupCodeOptions: { storeBackupCodes: 'encrypted' },
      }),
      ...oidcProviders(config, authDb, record),
    ],
  });
}

const SECOND_FACTOR_PATHS = new Set(['/two-factor/verify-totp', '/two-factor/verify-backup-code']);

/** The cookie of the second-factor challenge, named by the plugin (`TWO_FACTOR_COOKIE_NAME`). */
const TWO_FACTOR_CHALLENGE_COOKIE = 'two_factor';

/**
 * The person a second-factor challenge belongs to: the plugin keeps it in a signed cookie that
 * names a verification row whose value is the user id. Null when the challenge is gone.
 */
async function pendingSecondFactorUser(ctx: {
  context: {
    secret: string;
    createAuthCookie: (name: string) => { name: string };
    internalAdapter: {
      findVerificationValue: (identifier: string) => Promise<{ value: string } | null | undefined>;
    };
  };
  getSignedCookie: (name: string, secret: string) => Promise<string | null | false | undefined>;
}): Promise<string | null> {
  const cookie = ctx.context.createAuthCookie(TWO_FACTOR_CHALLENGE_COOKIE);
  const identifier = await ctx.getSignedCookie(cookie.name, ctx.context.secret);
  if (!identifier) return null;
  const found = await ctx.context.internalAdapter.findVerificationValue(identifier);
  return found?.value ?? null;
}

const SECOND_FACTOR_BY_PATH: Record<string, SecondFactor> = {
  '/two-factor/verify-totp': 'totp',
  '/two-factor/verify-backup-code': 'backup_code',
};

function methodOf(value: unknown): SignInMethod | null {
  return isSignInMethod(value) ? value : null;
}

/**
 * How this session proved who the person is: the method, and the second factor after a
 * password. Sessions remade by Better Auth (turning the second factor on or off) keep the method
 * of the session they replace; anything unknown is refused rather than guessed.
 */
export function sessionProof(
  context: { path?: string; params?: Record<string, unknown> } | null,
  previous: Record<string, unknown> = {},
): { signInMethod: SignInMethod; secondFactor: SecondFactor | null } {
  const path = context?.path;
  if (path === '/sign-in/email') return { signInMethod: 'password', secondFactor: null };
  const factor = path ? SECOND_FACTOR_BY_PATH[path] : undefined;
  if (factor) {
    // Without a session to replace, this is the second step of a password sign-in (the
    // two-factor plugin asks it only there); with one, the person just confirmed their app.
    const method = isSignInMethod(previous.signInMethod) ? previous.signInMethod : 'password';
    return { signInMethod: method, secondFactor: method === 'password' ? factor : null };
  }
  const providerId = context?.params?.id;
  if (isSignInMethod(providerId) && providerId !== 'password')
    return { signInMethod: providerId, secondFactor: null };
  if (isSignInMethod(previous.signInMethod)) {
    // Turning the second factor off ends it on this session too.
    const kept = path === '/two-factor/disable' ? null : previous.secondFactor;
    return {
      signInMethod: previous.signInMethod,
      secondFactor: isSecondFactor(kept) ? kept : null,
    };
  }
  throw new Error(`Cannot tell the sign-in method of ${path ?? 'an internal call'}`);
}

/**
 * A session with the password alone neither binds an authenticator app nor reads or turns off
 * one (SEC-4, `secondFactorChangeRefusal`): who stole the password would bind their own phone,
 * or read the key of the person's. The first app is set up after a link by email, or with SPID
 * or CIE.
 */
async function refuseWeakSecondFactorChange(
  authDb: Database,
  change: SecondFactorChange,
  found: {
    session: { signInMethod?: unknown; secondFactor?: unknown };
    user: { id: string; twoFactorEnabled?: unknown };
  } | null,
): Promise<void> {
  if (!found) return; // The endpoint itself answers 401.
  const method = found.session.signInMethod;
  if (!isSignInMethod(method))
    throw new APIError('UNAUTHORIZED', { message: 'Sessione non valida.' });
  const enabled = found.user.twoFactorEnabled === true;
  const needsLink =
    change === 'enable' && !enabled && !hasSecondFactor(method, found.session.secondFactor);
  const refusal = secondFactorChangeRefusal({
    method,
    secondFactor: found.session.secondFactor,
    change,
    enabled,
    enrollmentLink: needsLink ? await hasEnrollmentLink(authDb, found.user.id) : false,
  });
  if (!refusal) return;
  throw new APIError('FORBIDDEN', {
    code: SECOND_FACTOR_REFUSAL_CODES[refusal],
    message:
      refusal === 'enrollment_link_required'
        ? 'Per attivare l’app con la sola password serve prima un collegamento che arriva alla tua email: chiedilo da questa pagina (o alla segreteria), oppure entra con SPID o CIE.'
        : 'Questa sessione è entrata senza il codice dell’app: esci e rientra con il codice, oppure entra con SPID o CIE.',
  });
}

/** Whether the person has an authenticator app on: their password sign-in waits for the code. */
async function hasTwoFactor(authDb: Database, userId: string): Promise<boolean> {
  const [row] = await authDb
    .select({ on: users.twoFactorEnabled })
    .from(users)
    .where(eq(users.id, userId));
  return row?.on === true;
}

async function hasEnrollmentLink(authDb: Database, userId: string): Promise<boolean> {
  const [row] = await authDb
    .select({ id: authVerifications.id })
    .from(authVerifications)
    .where(
      and(
        eq(authVerifications.identifier, `${ENROLLMENT_LINK_PREFIX}${userId}`),
        eq(authVerifications.value, userId),
        gt(authVerifications.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** Clears the SEC-2 mark of a password chosen by an office; whether there was one. */
async function clearInvalidatedPassword(authDb: Database, userId: string): Promise<boolean> {
  const cleared = await authDb
    .update(authAccounts)
    .set({ passwordInvalidatedAt: null })
    .where(
      and(
        eq(authAccounts.userId, userId),
        eq(authAccounts.providerId, 'credential'),
        isNotNull(authAccounts.passwordInvalidatedAt),
      ),
    )
    .returning({ id: authAccounts.id });
  return cleared.length > 0;
}

/**
 * A password someone else chose (SEC-2) no longer signs in. Who types it right is told so, and
 * that the school sends a new invitation; who types it wrong gets the usual answer, so the
 * check reveals nothing to who does not know the password.
 */
async function refuseInvalidatedPassword(authDb: Database, body: unknown): Promise<void> {
  const { email, password } = (body ?? {}) as { email?: unknown; password?: unknown };
  if (typeof email !== 'string' || typeof password !== 'string') return;
  const [row] = await authDb
    .select({ hash: authAccounts.password })
    .from(authAccounts)
    .innerJoin(users, eq(users.id, authAccounts.userId))
    .where(
      and(
        eq(users.email, email.trim().toLowerCase()),
        eq(authAccounts.providerId, 'credential'),
        isNotNull(authAccounts.passwordInvalidatedAt),
      ),
    )
    .limit(1);
  if (!row?.hash) return;
  if (!(await verifyPassword({ hash: row.hash, password }))) return;
  throw new APIError('FORBIDDEN', {
    code: PASSWORD_RESET_REQUIRED,
    message:
      'Questa password l’aveva scelta la segreteria e non vale più: chiedi alla scuola un nuovo invito e scegline una tua.',
  });
}

function oidcProviders(
  config: AppConfig,
  authDb: Database,
  record: (event: AuthEvent) => Promise<void>,
) {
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
      // The identity is matched by codice fiscale only (src/auth/identity.ts); the email it
      // returns is the registered person's, so Better Auth links the account to them.
      mapProfileToUser: async (profile: Record<string, unknown>) => {
        const taxCode = taxCodeFromClaims(profile);
        const claimed = typeof profile.email === 'string' ? profile.email : null;
        const match = await matchIdentity(authDb, {
          taxCode,
          email: claimed,
          providerId: id,
          accountId: typeof profile.sub === 'string' ? profile.sub : null,
        });
        if (!match.ok) throw new APIError('UNAUTHORIZED', { message: match.reason });
        if (match.unlinkedFrom)
          await record({
            userId: match.unlinkedFrom,
            action: 'identity.unlink',
            details: { provider: id, reason: 'tax_code_of_another_person' },
          });
        if (match.taxCodeBound)
          await record({
            userId: match.userId,
            action: 'identity.tax_code_bind',
            details: { provider: id, reason: 'link_before_sec_1' },
          });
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
