import { z } from 'zod';

const optionalUrl = z.string().url().optional();

const ConfigSchema = z
  .object({
    DATABASE_URL: z.string().url(),
    AUTH_DATABASE_URL: z.string().url(),
    // Signs session cookies: at least 32 random characters, different in every environment.
    AUTH_SECRET: z.string().min(32),
    PUBLIC_API_URL: z.string().url().default('http://localhost:3001'),
    WEB_ORIGIN: z.string().url().default('http://localhost:3000'),
    PORT: z.coerce.number().int().positive().default(3001),
    APP_VERSION: z.string().default('0.0.0-dev'),
    // SPID and CIE arrive as OIDC through iam-proxy-italia (docs/auth.md). Both optional.
    SPID_OIDC_DISCOVERY_URL: optionalUrl,
    SPID_OIDC_CLIENT_ID: z.string().optional(),
    SPID_OIDC_CLIENT_SECRET: z.string().optional(),
    CIE_OIDC_DISCOVERY_URL: optionalUrl,
    CIE_OIDC_CLIENT_ID: z.string().optional(),
    CIE_OIDC_CLIENT_SECRET: z.string().optional(),
  })
  .superRefine((env, ctx) => {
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
  });

export type AppConfig = z.infer<typeof ConfigSchema>;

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
