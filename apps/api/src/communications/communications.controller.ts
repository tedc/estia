import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  CommunicationPageSchema,
  CommunicationSchema,
  idOf,
  type PageQuery,
  PageQuerySchema,
  type PublishCommunication,
  PublishCommunicationSchema,
  PublishedCommunicationSchema,
  ReadReceiptSchema,
  ReceiptsSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { CommunicationsService } from './communications.service';

const idPipe = new ZodValidationPipe(idOf('communication'));

@ApiTags('communications')
@Controller()
@UseGuards(SchoolContextGuard)
export class CommunicationsController {
  constructor(private readonly communicationsService: CommunicationsService) {}

  @Post('communications')
  @ApiOkResponse({ schema: openApiSchema(PublishedCommunicationSchema) })
  publish(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PublishCommunicationSchema)) body: PublishCommunication,
  ) {
    return this.communicationsService.publish(ctx, body);
  }

  @Get('me/communications')
  @ApiOkResponse({ schema: openApiSchema(z.array(CommunicationSchema)) })
  mine(@CurrentSchool() ctx: SchoolContext) {
    return this.communicationsService.mine(ctx);
  }

  /** The same as `GET /me/communications`, a page at a time (`?limit=&cursor=`). */
  @Get('me/communications/page')
  @ApiOkResponse({ schema: openApiSchema(CommunicationPageSchema) })
  minePage(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(PageQuerySchema)) query: PageQuery,
  ) {
    return this.communicationsService.minePage(ctx, query);
  }

  /** The communications I published, also those I do not receive myself. */
  @Get('me/communications/sent')
  @ApiOkResponse({ schema: openApiSchema(z.array(CommunicationSchema)) })
  sent(@CurrentSchool() ctx: SchoolContext) {
    return this.communicationsService.sent(ctx);
  }

  @Get('communications/:id')
  @ApiOkResponse({ schema: openApiSchema(CommunicationSchema) })
  get(@CurrentSchool() ctx: SchoolContext, @Param('id', idPipe) id: string) {
    return this.communicationsService.get(ctx, id);
  }

  /** Presa visione by the signed-in recipient. */
  @Post('communications/:id/read')
  @ApiOkResponse({ schema: openApiSchema(ReadReceiptSchema) })
  markRead(@CurrentSchool() ctx: SchoolContext, @Param('id', idPipe) id: string) {
    return this.communicationsService.markRead(ctx, id);
  }

  @Get('communications/:id/receipts')
  @ApiOkResponse({ schema: openApiSchema(ReceiptsSchema) })
  receipts(@CurrentSchool() ctx: SchoolContext, @Param('id', idPipe) id: string) {
    return this.communicationsService.receipts(ctx, id);
  }

  @Post('communications/:id/cancel')
  withdraw(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.communicationsService.withdraw(ctx, id, body);
  }
}
