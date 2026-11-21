import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { CLIENT_IP_HEADER } from './access-log';
import { AUTH_BASE_PATH, type Auth } from './auth';
import { lockoutKey, type SignInLockout } from './lockout';

/**
 * The only paths of Better Auth the register uses (SEC-6): sign-in with a password, with SPID or
 * CIE and its return, the second factor, sign-out, the current session, the link to choose a password, the person's
 * own change of password. Everything
 * else (update-user, list-sessions, change-email, delete-user, …) answers 404: the name is
 * changed by the office (`POST members/:userId/display-name`), the devices are in `/me/sessions`.
 */
const AUTH_ROUTES: readonly { method: 'GET' | 'POST'; path: RegExp }[] = [
  { method: 'POST', path: /^\/sign-in\/email$/ },
  { method: 'POST', path: /^\/sign-in\/social$/ },
  { method: 'POST', path: /^\/sign-in\/oauth2$/ },
  { method: 'GET', path: /^\/callback\/(?:spid|cie)$/ },
  { method: 'POST', path: /^\/callback\/(?:spid|cie)$/ },
  { method: 'GET', path: /^\/oauth2\/callback\/(?:spid|cie)$/ },
  { method: 'POST', path: /^\/oauth2\/callback\/(?:spid|cie)$/ },
  { method: 'POST', path: /^\/sign-out$/ },
  { method: 'GET', path: /^\/get-session$/ },
  { method: 'POST', path: /^\/request-password-reset$/ },
  { method: 'GET', path: /^\/reset-password\/[^/]+$/ },
  { method: 'POST', path: /^\/reset-password$/ },
  // The person's own new password, typing the old one (from a SPID or CIE session too, SEC-2).
  { method: 'POST', path: /^\/change-password$/ },
  { method: 'GET', path: /^\/error$/ },
  // The second factor (SEC-4): the code after the password, and the person's own app and codes.
  { method: 'POST', path: /^\/two-factor\/verify-(?:totp|backup-code)$/ },
  { method: 'POST', path: /^\/two-factor\/(?:enable|disable|get-totp-uri|generate-backup-codes)$/ },
];

/**
 * The path of Better Auth a request asks for, after `/api/auth`, as the URL parser reads it: dot
 * segments (`/./`, `/%2e/`, `/x/../`) resolved, the way Better Auth itself receives it from
 * `toFetchRequest`. Every decision of the bridge reads this, never the raw URL, so a path written
 * differently cannot reach a route while skipping its checks.
 */
export function authPath(url: string): string | null {
  const path = new URL(url, 'http://registro.invalid').pathname;
  if (!path.startsWith(`${AUTH_BASE_PATH}/`)) return null;
  return path.slice(AUTH_BASE_PATH.length);
}

/** Whether the register hands this request to Better Auth. */
export function isAuthRoute(method: string, url: string): boolean {
  const rest = authPath(url);
  return rest !== null && AUTH_ROUTES.some((r) => r.method === method && r.path.test(rest));
}

/**
 * Hands the paths above to Better Auth, which speaks the Fetch API: the Fastify request is turned
 * into a `Request` and the `Response` copied back, cookies included. The sign-in with a password
 * passes the counter per account first (SEC-3).
 */
export function registerAuthRoutes(
  fastify: FastifyInstance,
  auth: Auth,
  publicUrl: string,
  lockout?: SignInLockout,
): void {
  fastify.route({
    method: ['GET', 'POST'],
    url: `${AUTH_BASE_PATH}/*`,
    handler: async (request: FastifyRequest, reply: FastifyReply) => {
      if (!isAuthRoute(request.method, request.url))
        return reply.status(404).send({
          error: { code: 'not_found', message: 'Risorsa inesistente.', requestId: request.id },
        });
      const key =
        lockout && request.method === 'POST' && authPath(request.url) === '/sign-in/email'
          ? lockoutKey((request.body as { email?: unknown } | undefined)?.email)
          : null;
      // Counted before the password is tried, so guesses sent together cannot all pass.
      const attempt = lockout && key ? await lockout.begin(key) : null;
      if (attempt && 'wait' in attempt)
        return reply
          .status(429)
          .header('retry-after', String(attempt.wait))
          .send({
            error: {
              code: 'sign_in_locked',
              message: `Troppi tentativi con la password sbagliata: riprova tra ${waitText(attempt.wait)}.`,
              requestId: request.id,
            },
          });
      let response: Response;
      try {
        response = await auth.handler(toFetchRequest(request, publicUrl));
      } catch (error) {
        if (lockout && attempt) await lockout.finish(attempt, 500);
        throw error;
      }
      if (lockout && attempt) await lockout.finish(attempt, response.status);
      reply.status(response.status);
      for (const [name, value] of response.headers) {
        if (name.toLowerCase() !== 'set-cookie') reply.header(name, value);
      }
      const cookies = response.headers.getSetCookie();
      if (cookies.length > 0) reply.header('set-cookie', cookies);
      const text = response.body ? await response.text() : null;
      return reply.send(text === null ? null : withoutSessionToken(text, response));
    },
  });
}

function waitText(seconds: number): string {
  if (seconds < 90) return `${seconds} secondi`;
  const minutes = Math.ceil(seconds / 60);
  return minutes < 90 ? `${minutes} minuti` : `${Math.ceil(minutes / 60)} ore`;
}

/**
 * The session lives in an httpOnly cookie, which scripts cannot read. Better Auth also returns
 * the session token in the JSON body (`token`, `session.token`, the tokens in a list): a script
 * injected in the page could read it there and use the session elsewhere. Every `token` is
 * removed, at any depth: every client, browser or not, keeps the cookie of `set-cookie` and
 * sends it back (docs/auth.md).
 */
export function withoutSessionToken(text: string, response: Response): string {
  if (!response.headers.get('content-type')?.includes('application/json')) return text;
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return text;
  }
  if (typeof body !== 'object' || body === null) return text;
  return JSON.stringify(stripTokens(body));
}

function stripTokens(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripTokens);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== 'token')
      .map(([key, item]) => [key, stripTokens(item)]),
  );
}

/**
 * The headers through which a client could tell Better Auth an address of its choice. They are
 * dropped, and `x-forwarded-for` carries only the address Fastify trusts (`request.ip`, after
 * `TRUST_PROXY`): the limit per address cannot be dodged nor pooled by a forged header (SEC-3).
 */
const CLIENT_ADDRESS_HEADERS = new Set([
  'x-forwarded-for',
  'x-real-ip',
  'x-client-ip',
  'cf-connecting-ip',
  'true-client-ip',
  'fastly-client-ip',
  'x-cluster-client-ip',
  'forwarded',
]);

export function toFetchRequest(request: FastifyRequest, publicUrl: string): Request {
  const headers = toFetchHeaders(request.headers);
  for (const name of CLIENT_ADDRESS_HEADERS) headers.delete(name);
  if (request.ip) headers.set('x-forwarded-for', request.ip);
  // The address for access_log (SEC-11): Fastify's, never one the client claims.
  headers.delete(CLIENT_IP_HEADER);
  if (request.ip) headers.set(CLIENT_IP_HEADER, request.ip);
  const hasBody =
    request.method !== 'GET' && request.method !== 'HEAD' && request.body !== undefined;
  return new Request(new URL(request.url, publicUrl), {
    method: request.method,
    headers,
    ...(hasBody ? { body: JSON.stringify(request.body) } : {}),
  });
}

export function toFetchHeaders(source: FastifyRequest['headers']): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(source)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item);
  }
  return headers;
}
