import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { CLIENT_IP_HEADER } from './access-log';
import { AUTH_BASE_PATH, type Auth } from './auth';

/**
 * Hands every request under /api/auth to Better Auth, which speaks the Fetch API: the Fastify
 * request is turned into a `Request` and the `Response` copied back, cookies included.
 */
export function registerAuthRoutes(fastify: FastifyInstance, auth: Auth, publicUrl: string): void {
  fastify.route({
    method: ['GET', 'POST'],
    url: `${AUTH_BASE_PATH}/*`,
    handler: async (request: FastifyRequest, reply: FastifyReply) => {
      const response = await auth.handler(toFetchRequest(request, publicUrl));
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

/**
 * The session lives in an httpOnly cookie, which scripts cannot read. Better Auth also returns
 * the session token in the JSON body (`token`, `session.token`): a script injected in the page
 * could read it there and use the session elsewhere. It is removed: every client, browser or
 * not, keeps the cookie of `set-cookie` and sends it back (docs/auth.md).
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
  const record = body as Record<string, unknown>;
  delete record.token;
  if (typeof record.session === 'object' && record.session !== null)
    delete (record.session as Record<string, unknown>).token;
  return JSON.stringify(record);
}

export function toFetchRequest(request: FastifyRequest, publicUrl: string): Request {
  const headers = toFetchHeaders(request.headers);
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
