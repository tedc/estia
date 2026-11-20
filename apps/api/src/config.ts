import { DEFAULT_PUSH_SERVICE_HOSTS } from '@registro/domain';
import { z } from 'zod';
import { LOG_LEVELS } from './common/logger';
import { vapidKeysMatch } from './worker/web-push';

const optionalUrl = z.string().url().optional();

/**
 * Secrets that are public: the one of `.env.example` and those of the tests. Anyone can sign a
 * session cookie with them, so production refuses them.
 */
export const PUBLIC_SECRETS: readonly string[] = [
  'cambia-questo-segreto-con-32-caratteri-casuali',
  'test-secret-test-secret-test-secret-123',
  'openapi-only-openapi-only-openapi-only',
  'x'.repeat(32),
];

/**
 * Which proxies may tell the client address in X-Forwarded-For: `false` (none, the API faces the
 * clients), a number of hops counted from the right (`1`: the one proxy in front), or a comma
 * list of addresses and CIDR ranges. `true` is read as `1`: trusting every hop let a client
 * write its own address on the left (security audit of 20/11, B9).
 */
export type TrustProxy = false | number | string[];

export function parseTrustProxy(value: string): TrustProxy | null {
  const v = value.trim();
  if (v === 'false' || v === '0') return false;
  if (v === 'true') return 1;
  if (/^\d+$/.test(v)) return Number(v);
  const items = v
    .split(',')
    .map((i) => i.trim())
    .filter(Boolean);
  const address = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f:]*:[0-9a-f:.]*)(?:\/\d{1,3})?$/i;
  if (items.length === 0 || !items.every((i) => address.test(i))) return null;
  return items;
}

const ConfigSchema = z
  .object({
    DATABASE_URL: z.string().url(),
    AUTH_DATABASE_URL: z.string().url(),
    // Signs session cookies: at least 32 random characters, different in every environment.
    AUTH_SECRET: z.string().min(32),
    // In production both are written explicitly, with https:// (the cookie needs Secure).
    PUBLIC_API_URL: z.string().url().optional(),
    WEB_ORIGIN: z.string().url().optional(),
    PORT: z.coerce.number().int().positive().default(3001),
    APP_VERSION: z.string().default('0.0.0-dev'),
    // SPID and CIE arrive as OIDC through iam-proxy-italia (docs/auth.md). Both optional.
    SPID_OIDC_DISCOVERY_URL: optionalUrl,
    SPID_OIDC_CLIENT_ID: z.string().optional(),
    SPID_OIDC_CLIENT_SECRET: z.string().optional(),
    CIE_OIDC_DISCOVERY_URL: optionalUrl,
    CIE_OIDC_CLIENT_ID: z.string().optional(),
    CIE_OIDC_CLIENT_SECRET: z.string().optional(),
    // Attachments (docs/decisions.md): a local folder for development, S3-compatible in production.
    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    STORAGE_LOCAL_DIR: z.string().min(1).default('./storage'),
    S3_ENDPOINT: optionalUrl,
    S3_REGION: z.string().optional(),
    S3_BUCKET: z
      .string()
      .regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/, 'not a bucket name')
      .optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    ATTACHMENT_MAX_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .max(50 * 1024 * 1024)
      .default(10 * 1024 * 1024),
    // Requests per minute and address on the public pages (albo, transparency), without sign-in.
    PUBLIC_RATE_LIMIT: z.coerce.number().int().positive().default(120),
    // Behind a reverse proxy (Coolify, Traefik, nginx): which hops of X-Forwarded-For to trust
    // (parseTrustProxy above): `1` for the one proxy in front, or its addresses and CIDR ranges.
    TRUST_PROXY: z
      .string()
      .default('false')
      .transform((v, ctx) => {
        const parsed = parseTrustProxy(v);
        if (parsed === null) {
          ctx.addIssue({
            code: 'custom',
            message: 'false, a number of hops, or a comma list of addresses and CIDR ranges',
          });
          return z.NEVER;
        }
        return parsed;
      }),
    // Sign-in attempts per address (Better Auth, in the database: shared by every instance).
    // Wide enough for a whole school behind one NAT; the counter per account does the rest.
    SIGN_IN_RATE_LIMIT: z.coerce.number().int().positive().default(30),
    // A session lasts at most this many hours from the sign-in, used or not (SEC-5); the
    // inactivity that closes it is the school's choice (session settings).
    SESSION_MAX_HOURS: z.coerce
      .number()
      .int()
      .min(1)
      .max(24 * 30)
      .default(12),
    // `/docs` and `/docs-json` (Swagger and the OpenAPI) answer anyone unless set to false.
    DOCS_PUBLIC: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),
    // `/health` tells the version and the database state too; off by default in production,
    // where it answers only with the status.
    HEALTH_DETAILS: z.enum(['true', 'false']).optional(),
    // JSON lines on standard output, never personal data (src/common/logger.ts).
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
    // `production` turns off what exists only for development (the fake payment partner).
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    // pagoPA notices go through a payment partner (src/payment-gateway/): only `fake` exists, and
    // never in production. `none` turns payments off (503); it is the default in production.
    PAYMENTS_DRIVER: z.string().optional(),
    // The notification worker: `log` (development) or `email` by SMTP, with a provider whose
    // servers are in the EU (docs/decisions.md). Push goes out when the VAPID keys are set.
    NOTIFY_TRANSPORT: z.enum(['log', 'email']).default('log'),
    // Web Push (NOT-3): the server's P-256 key pair, base64url (`pnpm --filter @registro/api
    // vapid-keys` makes one), and a contact for the push services. All three or none.
    VAPID_PUBLIC_KEY: z
      .string()
      .regex(/^[A-Za-z0-9_-]{87}$/, 'not a P-256 public key')
      .optional(),
    VAPID_PRIVATE_KEY: z
      .string()
      .regex(/^[A-Za-z0-9_-]{43}$/, 'not a P-256 private key')
      .optional(),
    VAPID_SUBJECT: z
      .string()
      .regex(/^(mailto:|https:\/\/)\S+$/, 'a mailto: or https:// address')
      .optional(),
    // The push services the worker may post to, comma separated (a host covers its subdomains).
    PUSH_SERVICE_HOSTS: z
      .string()
      .optional()
      .transform((v) =>
        v
          ? v
              .split(',')
              .map((h) => h.trim())
              .filter(Boolean)
          : [...DEFAULT_PUSH_SERVICE_HOSTS],
      ),
    SMTP_HOST: z.string().min(1).optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    // true: TLS from the first byte (port 465); false: STARTTLS, always required.
    SMTP_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    SMTP_USER: z.string().min(1).optional(),
    SMTP_PASSWORD: z.string().min(1).optional(),
    SMTP_FROM: z.string().min(3).optional(),
    // Antivirus on attachments: ClamAV (clamd) in production, the EICAR-only scanner in
    // development and tests (the default there), or none. In production only clamd, or none with
    // the explicit waiver VIRUS_SCANNER_WAIVED=true (docs/deploy.md).
    VIRUS_SCANNER: z.enum(['none', 'test-signature', 'clamd']).optional(),
    VIRUS_SCANNER_WAIVED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    CLAMD_HOST: z.string().optional(),
    CLAMD_PORT: z.coerce.number().int().positive().default(3310),
    // The school's PEC mailbox for the protocol (src/protocol/pec-gateway.ts): `fake` (development
    // and tests, never in production) or `none` (no PEC: its routes answer 503; the default in
    // production). The real driver is still to be written.
    PEC_DRIVER: z.enum(['none', 'fake']).optional(),
    // The conservatore that receives the daily register of protocol (src/protocol/preservation-
    // gateway.ts): only `fake` exists, never in production; `none` (the default in production)
    // leaves the school to record deliveries made by hand.
    PRESERVATION_DRIVER: z.enum(['none', 'fake']).optional(),
    // Shared with the payment partner to sign its callbacks (POST /payments/callback).
    PAYMENTS_CALLBACK_SECRET: z.string().min(32).optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') productionChecks(env, ctx);
    if (env.STORAGE_DRIVER === 's3') {
      const keys = [
        'S3_ENDPOINT',
        'S3_REGION',
        'S3_BUCKET',
        'S3_ACCESS_KEY_ID',
        'S3_SECRET_ACCESS_KEY',
      ] as const;
      for (const key of keys)
        if (env[key] === undefined)
          ctx.addIssue({ code: 'custom', path: [key], message: 'required with STORAGE_DRIVER=s3' });
    }
    if (env.VIRUS_SCANNER === 'clamd' && env.CLAMD_HOST === undefined)
      ctx.addIssue({
        code: 'custom',
        path: ['CLAMD_HOST'],
        message: 'required with VIRUS_SCANNER=clamd',
      });
    if (env.PAYMENTS_DRIVER !== undefined && !['none', 'fake'].includes(env.PAYMENTS_DRIVER))
      ctx.addIssue({
        code: 'custom',
        path: ['PAYMENTS_DRIVER'],
        message: `no payment driver "${env.PAYMENTS_DRIVER}" yet: only "none" and "fake" exist, the link to a pagoPA partner is still to be built (docs/gaps.md)`,
      });
    // A fake partner marks notices paid without money and hands families codes pagoPA refuses.
    if (env.NODE_ENV === 'production' && env.PAYMENTS_DRIVER === 'fake')
      ctx.addIssue({
        code: 'custom',
        path: ['PAYMENTS_DRIVER'],
        message: 'the fake payment driver is for development only, never with NODE_ENV=production',
      });
    // A fake conservatore answers «preserved» and keeps nothing.
    if (env.NODE_ENV === 'production' && env.PRESERVATION_DRIVER === 'fake')
      ctx.addIssue({
        code: 'custom',
        path: ['PRESERVATION_DRIVER'],
        message:
          'the fake preservation driver is for development only, never with NODE_ENV=production',
      });
    if (env.NOTIFY_TRANSPORT === 'email')
      for (const key of ['SMTP_HOST', 'SMTP_FROM'] as const)
        if (env[key] === undefined)
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: 'required with NOTIFY_TRANSPORT=email',
          });
    const vapid = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'] as const;
    const vapidSet = vapid.filter((k) => env[k] !== undefined);
    if (vapidSet.length > 0 && vapidSet.length < vapid.length)
      ctx.addIssue({
        code: 'custom',
        path: ['VAPID'],
        message: `set all of ${vapid.join(', ')} or none`,
      });
    else if (
      env.VAPID_PUBLIC_KEY &&
      env.VAPID_PRIVATE_KEY &&
      !vapidKeysMatch(env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY)
    )
      ctx.addIssue({
        code: 'custom',
        path: ['VAPID_PRIVATE_KEY'],
        message: 'not the private key of VAPID_PUBLIC_KEY',
      });
    for (const provider of ['SPID', 'CIE'] as const) {
      const keys = [
        `${provider}_OIDC_DISCOVERY_URL`,
        `${provider}_OIDC_CLIENT_ID`,
        `${provider}_OIDC_CLIENT_SECRET`,
      ] as const;
      const set = keys.filter((k) => env[k] !== undefined);
      if (set.length > 0 && set.length < keys.length) {
        ctx.addIssue({
          code: 'custom',
          path: [provider],
          message: `set all of ${keys.join(', ')} or none`,
        });
      }
    }
  })
  .transform((env) => ({
    ...env,
    PUBLIC_API_URL: env.PUBLIC_API_URL ?? 'http://localhost:3001',
    WEB_ORIGIN: env.WEB_ORIGIN ?? 'http://localhost:3000',
    VIRUS_SCANNER: env.VIRUS_SCANNER ?? 'test-signature',
    PEC_DRIVER: env.PEC_DRIVER ?? (env.NODE_ENV === 'production' ? 'none' : 'fake'),
    HEALTH_DETAILS: env.HEALTH_DETAILS
      ? env.HEALTH_DETAILS === 'true'
      : env.NODE_ENV !== 'production',
    PAYMENTS_DRIVER: (env.PAYMENTS_DRIVER ?? (env.NODE_ENV === 'production' ? 'none' : 'fake')) as
      | 'none'
      | 'fake',
    PRESERVATION_DRIVER:
      env.PRESERVATION_DRIVER ?? (env.NODE_ENV === 'production' ? 'none' : 'fake'),
  }));

export type AppConfig = z.infer<typeof ConfigSchema>;

interface RawConfig {
  PUBLIC_API_URL?: string;
  WEB_ORIGIN?: string;
  S3_ENDPOINT?: string;
  AUTH_SECRET: string;
  VIRUS_SCANNER?: string;
  VIRUS_SCANNER_WAIVED: boolean;
  PEC_DRIVER?: string;
}

/**
 * What production refuses, all at once (security audit of 20/11, B16-B18): the antivirus of the
 * tests or none without a waiver, the fake PEC, a public secret, addresses without https or left
 * to the development defaults.
 */
function productionChecks(env: RawConfig, ctx: z.RefinementCtx) {
  const issue = (path: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message });
  if (env.VIRUS_SCANNER === undefined || env.VIRUS_SCANNER === 'test-signature')
    issue(
      'VIRUS_SCANNER',
      'with NODE_ENV=production the antivirus is clamd (the test scanner knows only EICAR)',
    );
  else if (env.VIRUS_SCANNER === 'none' && !env.VIRUS_SCANNER_WAIVED)
    issue(
      'VIRUS_SCANNER',
      'none in production only with VIRUS_SCANNER_WAIVED=true, a waiver written in docs/deploy.md',
    );
  if (env.PEC_DRIVER === 'fake')
    issue(
      'PEC_DRIVER',
      'the fake PEC driver is for development only, never with NODE_ENV=production',
    );
  for (const key of ['PUBLIC_API_URL', 'WEB_ORIGIN'] as const) {
    const value = env[key];
    if (value === undefined) issue(key, 'required with NODE_ENV=production');
    else if (!value.startsWith('https://'))
      issue(key, 'https:// with NODE_ENV=production (the session cookie needs Secure)');
  }
  if (env.S3_ENDPOINT !== undefined && !env.S3_ENDPOINT.startsWith('https://'))
    issue('S3_ENDPOINT', 'https:// with NODE_ENV=production');
  if (PUBLIC_SECRETS.includes(env.AUTH_SECRET))
    issue(
      'AUTH_SECRET',
      'a public secret (the example or a test one): openssl rand -base64 36 makes a new one',
    );
}

/** Fails at startup, with every problem listed, rather than at the first request. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  // `KEY=` in a .env file means "not set", not "set to the empty string".
  const present = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''));
  const result = ConfigSchema.safeParse(present);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid configuration:\n${problems.join('\n')}`);
  }
  return result.data;
}
