import { type DynamicModule, Module, type OnApplicationShutdown } from '@nestjs/common';
import { createDatabase, type DatabaseHandle } from '@registro/db';
import { createAuth } from './auth/auth';
import { APP_CONFIG, AUTH, DATABASE } from './common/tokens';
import type { AppConfig } from './config';
import { HealthController } from './health/health.controller';
import { MeController } from './me/me.controller';
import { SchoolContextGuard } from './school-context/school-context.guard';

@Module({})
export class AppModule implements OnApplicationShutdown {
  private static handles: DatabaseHandle[] = [];

  /** Two connections on purpose: school data under RLS, and sign-in (docs/architecture.md). */
  static forRoot(config: AppConfig): DynamicModule {
    const app = createDatabase(config.DATABASE_URL);
    const authDb = createDatabase(config.AUTH_DATABASE_URL);
    AppModule.handles = [app, authDb];
    return {
      module: AppModule,
      controllers: [HealthController, MeController],
      providers: [
        { provide: APP_CONFIG, useValue: config },
        { provide: DATABASE, useValue: app.db },
        { provide: AUTH, useValue: createAuth(config, authDb.db) },
        SchoolContextGuard,
      ],
      exports: [AUTH],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all(AppModule.handles.map((h) => h.close()));
  }
}
