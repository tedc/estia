import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import type { Auth } from './auth/auth';
import { registerAuthRoutes } from './auth/routes';
import { JsonLogger, type LogSink } from './common/logger';
import { AUTH, LOGGER } from './common/tokens';
import { type AppConfig, loadConfig } from './config';

export async function createApp(
  config: AppConfig,
  options: { logSink?: LogSink } = {},
): Promise<NestFastifyApplication> {
  const logger = new JsonLogger(config.LOG_LEVEL, options.logSink);
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.forRoot(config, logger),
    // Every request gets a fresh random id, never one sent by the client: it ties an error body
    // to its log line without letting a caller forge or reuse ids.
    new FastifyAdapter({ genReqId: () => randomUUID(), requestIdHeader: false }),
    { logger },
  );
  app.enableShutdownHooks();
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', async (request, reply) => {
      reply.header('x-request-id', request.id);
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
  app.enableCors({ origin: config.WEB_ORIGIN, credentials: true });
  registerAuthRoutes(
    app.getHttpAdapter().getInstance(),
    app.get<Auth>(AUTH),
    config.PUBLIC_API_URL,
  );

  const openApi = new DocumentBuilder()
    .setTitle('Registro API')
    .setVersion(config.APP_VERSION)
    .addCookieAuth('better-auth.session_token')
    .addGlobalParameters({ name: 'x-school-id', in: 'header', required: false })
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, openApi));
  return app;
}

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const app = await createApp(config);
  await app.listen(config.PORT, '0.0.0.0');
}

if (require.main === module) void bootstrap();
