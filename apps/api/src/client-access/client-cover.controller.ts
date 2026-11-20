import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CoverDashboardSchema, DateSchema, idOf } from '@registro/contracts';
import { todayInItaly } from '../common/access';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ClientCoverService } from './client-cover.service';
import { type ClientContext, ClientTokenGuard, CurrentClient } from './client-token.guard';

/** The routes of «Supplenze» outside the register (TOOL-2), with its Bearer token only. */
@ApiTags('client-access')
@ApiBearerAuth()
@Controller('client')
@UseGuards(ClientTokenGuard)
export class ClientCoverController {
  constructor(private readonly cover: ClientCoverService) {}

  /** The cover dashboard of `date` (today), of one plesso or the whole school. */
  @Get('cover')
  @ApiOkResponse({ schema: openApiSchema(CoverDashboardSchema) })
  dashboard(
    @CurrentClient() ctx: ClientContext,
    @Query('date', new ZodValidationPipe(DateSchema.optional())) date?: string,
    @Query('campusId', new ZodValidationPipe(idOf('campus').optional())) campusId?: string,
  ) {
    return this.cover.dashboard(ctx, date ?? todayInItaly(), campusId);
  }
}
