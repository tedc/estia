import { z } from 'zod';

/**
 * The settings of one deployment of a tool, read at build time (a static site has no server):
 * each school, or whoever publishes the tool, sets its own. Nothing here is fixed in the code.
 * Without the register the tool still works alone; without Google it saves in the browser and
 * to a file. A value that is there but wrong stops the build, every error together.
 */
export interface ToolConfig {
  /** The register this deployment connects to, if any (PRV-2). */
  register: {
    /** Where the API answers, e.g. `https://api.registro.scuola.it`. */
    apiUrl: string;
    /** Where the register's web app is: its page `/collega` asks the teacher's consent. */
    webUrl: string;
    /** The `client_id` the school gave the tool when it registered it (`apc_…`). */
    clientId: string;
  } | null;
  /** The OAuth client id of Google for this deployment («Entra con Google», `drive.file`). */
  googleClientId: string | null;
  /** The path the site is published under (GitHub Pages of a project: `/estia-orario`). */
  basePath: string;
}

/** The raw values, as the app reads them from `process.env.NEXT_PUBLIC_…`. */
export interface ToolEnv {
  registerApiUrl?: string | undefined;
  registerWebUrl?: string | undefined;
  registerClientId?: string | undefined;
  googleClientId?: string | undefined;
  basePath?: string | undefined;
}

const blank = (v: string | undefined) =>
  v === undefined || v.trim() === '' ? undefined : v.trim();
const httpUrl = z
  .url({ protocol: /^https?$/ })
  .transform((u) => u.replace(/\/+$/, ''))
  .optional();

const EnvSchema = z
  .object({
    registerApiUrl: httpUrl,
    registerWebUrl: httpUrl,
    registerClientId: z
      .string()
      .regex(/^apc_[A-Za-z0-9]+$/, 'expected the client_id of the register (apc_…)')
      .optional(),
    googleClientId: z
      .string()
      .regex(/\.apps\.googleusercontent\.com$/, 'expected a Google OAuth client id')
      .optional(),
    basePath: z
      .string()
      .regex(/^(\/[A-Za-z0-9._-]+)*$/, 'expected a path like /estia-orario, without a final /')
      .optional(),
  })
  .superRefine((env, ctx) => {
    const register = [env.registerApiUrl, env.registerWebUrl, env.registerClientId];
    if (register.some(Boolean) && !register.every(Boolean))
      ctx.addIssue({
        code: 'custom',
        message:
          'the register needs all three: NEXT_PUBLIC_REGISTER_API_URL, NEXT_PUBLIC_REGISTER_WEB_URL, NEXT_PUBLIC_REGISTER_CLIENT_ID',
      });
  });

export function parseToolConfig(env: ToolEnv): ToolConfig {
  const parsed = EnvSchema.safeParse({
    registerApiUrl: blank(env.registerApiUrl),
    registerWebUrl: blank(env.registerWebUrl),
    registerClientId: blank(env.registerClientId),
    googleClientId: blank(env.googleClientId),
    basePath: blank(env.basePath),
  });
  if (!parsed.success)
    throw new Error(
      `Configuration of the tool is wrong:\n${parsed.error.issues
        .map((i) => `- ${i.path.join('.') || 'register'}: ${i.message}`)
        .join('\n')}`,
    );
  const e = parsed.data;
  return {
    register:
      e.registerApiUrl && e.registerWebUrl && e.registerClientId
        ? { apiUrl: e.registerApiUrl, webUrl: e.registerWebUrl, clientId: e.registerClientId }
        : null,
    googleClientId: e.googleClientId ?? null,
    basePath: e.basePath ?? '',
  };
}
