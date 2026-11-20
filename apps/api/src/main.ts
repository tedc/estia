import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { UnsupportedMediaTypeException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { SwaggerModule } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { AppModule } from './app.module';
import type { Auth } from './auth/auth';
import { SignInLockout } from './auth/lockout';
import { registerAuthRoutes } from './auth/routes';
import { JsonLogger, type LogSink } from './common/logger';
import { buildOpenApiDocument } from './common/openapi-document';
import { RateLimiter } from './common/rate-limit';
import { securityHeaders } from './common/security-headers';
import { AUTH, AUTH_DATABASE, DATABASE } from './common/tokens';
import { type AppConfig, loadConfig, type TrustProxy } from './config';

export async function createApp(
  config: AppConfig,
  options: { logSink?: LogSink } = {},
): Promise<NestFastifyApplication> {
  const logger = new JsonLogger(config.LOG_LEVEL, options.logSink);
  const publicLimiter = new RateLimiter(config.PUBLIC_RATE_LIMIT);
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.forRoot(config, logger),
    // Every request gets a fresh random id, never one sent by the client: it ties an error body
    // to its log line without letting a caller forge or reuse ids.
    new FastifyAdapter({
      genReqId: () => randomUUID(),
      requestIdHeader: false,
      trustProxy: fastifyTrustProxy(config.TRUST_PROXY),
    }),
    { logger },
  );
  app.enableShutdownHooks();
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', async (request, reply) => {
      reply.header('x-request-id', request.id);
      // Second defences on every answer (SEC-13): no sniffing, no framing, no referrer.
      // Every check reads the route Fastify matched, not the raw URL: `/%70ublic/…` or `/%64ocs`
      // reach the same routes as `/public/…` and `/docs`, and must not dodge their rules.
      const route = routeOf(request);
      for (const [name, value] of securityHeaders(route)) reply.header(name, value);
      if (!config.DOCS_PUBLIC && (isDocs(route) || isDocs(request.url))) {
        void reply.code(404).send({
          error: { code: 'not_found', message: 'Risorsa inesistente.', requestId: request.id },
        });
        return reply;
      }
      // The public pages answer anyone: a limit per address keeps loops and crawlers off them;
      // so does the token endpoint of external tools.
      // Either spelling counts: the matched route (encodings) or the URL (the CORS preflight,
      // which matches Nest's catch-all OPTIONS route).
      if (![route, request.url].some((u) => isPublic(u) || isTokenEndpoint(u))) return;
      const wait = publicLimiter.takeAddress(request.ip);
      if (wait === null) return;
      void reply
        .code(429)
        .header('retry-after', String(wait))
        .send({
          error: {
            code: 'too_many_requests',
            message: 'Troppe richieste: riprova tra poco.',
            requestId: request.id,
          },
        });
      return reply;
    })
    // Answers with data of the school, of minors too, stay out of the caches of shared PCs:
    // `no-store` unless the route chose its own policy or is a public page (SEC-13).
    .addHook('onSend', async (request, reply, payload) => {
      if (!reply.hasHeader('cache-control') && !isPublic(routeOf(request)))
        reply.header('cache-control', 'no-store');
      return payload;
    })
    // One line per request: the route pattern, never the URL with its ids and query.
    .addHook('onResponse', async (request, reply) => {
      logger.write('info', 'request', {
        requestId: request.id,
        method: request.method,
        route: request.routeOptions.url ?? 'unmatched',
        status: reply.statusCode,
        ms: Math.round(reply.elapsedTime),
      });
    });
  // Attachments arrive as raw bytes: the type is read from the content, the size is capped here.
  app
    .getHttpAdapter()
    .getInstance()
    .addContentTypeParser(
      'application/octet-stream',
      { parseAs: 'buffer', bodyLimit: config.ATTACHMENT_MAX_BYTES },
      (_request, body, done) => done(null, body),
    );
  // The token endpoint of external tools (RFC 6749 § 4.1.3) takes a form, as the standard asks;
  // only there: elsewhere a form would let another site post with the session cookie.
  // Registered through Nest, so that its own form parser is not added on top at init.
  app.useBodyParser('application/x-www-form-urlencoded', {}, (request, body, done) => {
    if (!isTokenEndpoint(request.url)) {
      done(new UnsupportedMediaTypeException(), undefined);
      return;
    }
    done(null, Object.fromEntries(new URLSearchParams(String(body))));
  });
  // The webapp calls with its session cookie, from its own origin only. The public pages (albo,
  // Amministrazione trasparente) are read by the school's website from any origin, without
  // cookies: the browser never sends a session there.
  app.enableCors({
    delegator: (request, callback) =>
      callback(
        null,
        isPublic(request.url ?? '')
          ? isPublicForm(request.url ?? '')
            ? // The form of the messe a disposizione (PERS-10) is sent from the school's pages,
              // still without cookies: JSON and the bytes of the curriculum.
              {
                origin: '*',
                methods: ['GET', 'HEAD', 'POST'],
                allowedHeaders: ['content-type'],
                credentials: false,
              }
            : { origin: '*', methods: ['GET', 'HEAD'], credentials: false }
          : // External tools are browser apps of other origins with a Bearer token and no
            // cookie (PRV-2): any origin, never credentials, so the session cannot be used.
            isClientRoute(request.url ?? '')
            ? {
                origin: '*',
                methods: ['GET', 'POST'],
                allowedHeaders: ['authorization', 'content-type'],
                credentials: false,
              }
            : { origin: config.WEB_ORIGIN, credentials: true },
      ),
  });
  registerAuthRoutes(
    app.getHttpAdapter().getInstance(),
    app.get<Auth>(AUTH),
    config.PUBLIC_API_URL,
    new SignInLockout(app.get(AUTH_DATABASE), app.get(DATABASE), logger),
  );

  SwaggerModule.setup('docs', app, buildOpenApiDocument(app, config.APP_VERSION));
  return app;
}

/**
 * The pattern of the route Fastify matched (`/public/schools/:code/albo`), which is what the
 * request reaches whatever its encoding; the raw URL when no route matched (a 404).
 */
function routeOf(request: FastifyRequest): string {
  return request.routeOptions.url ?? request.url;
}

/**
 * The routes anyone may call without signing in: `src/albo/public.controller.ts` and the form of
 * the messe a disposizione (`src/staff-hiring/mad.controller.ts`).
 */
function isPublic(url: string): boolean {
  return url.startsWith('/public/');
}

/**
 * `TRUST_PROXY` for Fastify: a number of hops is trusted from the right (the proxy nearest the
 * API first), as proxy-addr counts them; a list of addresses and ranges as it is.
 */
export function fastifyTrustProxy(
  trust: TrustProxy,
): boolean | string[] | ((address: string, hop: number) => boolean) {
  if (typeof trust === 'number') return (_address: string, hop: number) => hop < trust;
  return trust;
}

/** Swagger and the OpenAPI document (`/docs`, `/docs-json`, `/docs-yaml`). */
function isDocs(url: string): boolean {
  return /^\/docs(?:[-/?]|$)/.test(url);
}

/** The public form of the messe a disposizione (`src/staff-hiring/mad.controller.ts`). */
function isPublicForm(url: string): boolean {
  return /^\/public\/schools\/[^/?]+\/mad(?:[/?]|$)/.test(url);
}

/** The token endpoint of external tools (`src/client-access/oauth.controller.ts`). */
function isTokenEndpoint(url: string): boolean {
  return url === '/oauth/token' || url.startsWith('/oauth/token?');
}

/** The routes of external tools, with a Bearer token (`src/client-access/`). */
function isClientRoute(url: string): boolean {
  return isTokenEndpoint(url) || url.startsWith('/client/');
}

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const app = await createApp(config);
  await app.listen(config.PORT, '0.0.0.0');
}

if (require.main === module) void bootstrap();
