import { type DynamicModule, Module, type OnApplicationShutdown } from '@nestjs/common';
import { createDatabase, type DatabaseHandle } from '@registro/db';
import { APP_CONFIG, DATABASE } from './common/tokens';
import type { AppConfig } from './config';
import { HealthController } from './health/health.controller';

@Module({})
export class AppModule implements OnApplicationShutdown {
  private static handle: DatabaseHandle | undefined;

  static forRoot(config: AppConfig): DynamicModule {
    const handle = createDatabase(config.DATABASE_URL);
    AppModule.handle = handle;
    return {
      module: AppModule,
      controllers: [HealthController],
      providers: [
        { provide: APP_CONFIG, useValue: config },
        { provide: DATABASE, useValue: handle.db },
      ],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await AppModule.handle?.close();
  }
}
