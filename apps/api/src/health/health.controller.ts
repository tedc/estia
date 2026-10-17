import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { type HealthResponse, HealthResponseSchema } from '@registro/contracts';
import type { Database } from '@registro/db';
import { sql } from 'drizzle-orm';
import { openApiSchema } from '../common/openapi-schema';
import { APP_CONFIG, DATABASE } from '../common/tokens';
import type { AppConfig } from '../config';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get()
  @ApiOkResponse({ schema: openApiSchema(HealthResponseSchema) })
  async getHealth(): Promise<HealthResponse> {
    const database = await this.pingDatabase();
    return {
      status: database === 'ok' ? 'ok' : 'degraded',
      version: this.config.APP_VERSION,
      database,
    };
  }

  private async pingDatabase(): Promise<HealthResponse['database']> {
    try {
      await this.db.execute(sql`select 1`);
      return 'ok';
    } catch {
      return 'unreachable';
    }
  }
}
