import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  type CancelPaperDelivery,
  CancelPaperDeliverySchema,
  type CancelRequest,
  CancelRequestSchema,
  type ChangeDeliveryDeadline,
  ChangeDeliveryDeadlineSchema,
  type CreateDeliveryCampaign,
  CreateDeliveryCampaignSchema,
  type DeliveriesQuery,
  DeliveriesQuerySchema,
  type DeliveryCampaignListQuery,
  DeliveryCampaignListQuerySchema,
  DeliveryCampaignSchema,
  DeliveryDashboardSchema,
  idOf,
  MyDeliverySchema,
  type RecordPaperDelivery,
  RecordPaperDeliverySchema,
} from '@registro/contracts';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { DeliveryCampaignsService } from './delivery-campaigns.service';

const campaignId = new ZodValidationPipe(idOf('deliveryCampaign'));

/**
 * Delivery campaigns of documents to the students' office (DOC-4): a template, who hands it in,
 * a deadline; the dashboard of who handed in, who is late, whose was sent back.
 */
@ApiTags('delivery-campaigns')
@Controller('delivery-campaigns')
@UseGuards(SchoolContextGuard)
export class DeliveryCampaignsController {
  constructor(private readonly campaigns: DeliveryCampaignsService) {}

  @Post()
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateDeliveryCampaignSchema)) body: CreateDeliveryCampaign,
  ) {
    return this.campaigns.create(ctx, body);
  }

  /** The campaigns of the school (of a year), latest deadline first, with their counts. */
  @Get()
  @ApiOkResponse({ schema: openApiSchema(z.array(DeliveryCampaignSchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(DeliveryCampaignListQuerySchema)) query: DeliveryCampaignListQuery,
  ) {
    return this.campaigns.list(ctx, query);
  }

  /** What the person signed in must hand in, in the open campaigns. */
  @Get('mine')
  @ApiOkResponse({ schema: openApiSchema(z.array(MyDeliverySchema)) })
  mine(@CurrentSchool() ctx: SchoolContext) {
    return this.campaigns.mine(ctx);
  }

  /** Who handed in, who is late, whose was sent back: by campus, school order, class. */
  @Get(':id')
  @ApiOkResponse({ schema: openApiSchema(DeliveryDashboardSchema) })
  dashboard(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', campaignId) id: string,
    @Query(new ZodValidationPipe(DeliveriesQuerySchema)) query: DeliveriesQuery,
  ) {
    return this.campaigns.dashboard(ctx, id, query);
  }

  /** The same dashboard as CSV for a spreadsheet, with the same filters. */
  @Get(':id/export')
  @ApiProduces('text/csv')
  async export(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', campaignId) id: string,
    @Query(new ZodValidationPipe(DeliveriesQuerySchema)) query: DeliveriesQuery,
    @Res() reply: FastifyReply,
  ) {
    const { csv, filename } = await this.campaigns.csv(ctx, id, query);
    await reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('cache-control', 'private, no-store')
      .header('content-disposition', `attachment; filename="${filename}"`)
      .send(csv);
  }

  /** A new deadline for this campaign, while it is open. */
  @Post(':id/deadline')
  changeDeadline(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', campaignId) id: string,
    @Body(new ZodValidationPipe(ChangeDeliveryDeadlineSchema)) body: ChangeDeliveryDeadline,
  ) {
    return this.campaigns.changeDeadline(ctx, id, body);
  }

  @Post(':id/close')
  close(@CurrentSchool() ctx: SchoolContext, @Param('id', campaignId) id: string) {
    return this.campaigns.close(ctx, id);
  }

  /** Cancelled with a reason: it stays, marked cancelled, never deleted. */
  @Post(':id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', campaignId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.campaigns.cancel(ctx, id, body.reason);
  }

  /** A document handed in on paper, recorded by the office (DOC-6). */
  @Post(':id/paper-deliveries')
  recordPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', campaignId) id: string,
    @Body(new ZodValidationPipe(RecordPaperDeliverySchema)) body: RecordPaperDelivery,
  ) {
    return this.campaigns.recordPaper(ctx, id, body);
  }

  @Post(':id/paper-deliveries/cancel')
  cancelPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', campaignId) id: string,
    @Body(new ZodValidationPipe(CancelPaperDeliverySchema)) body: CancelPaperDelivery,
  ) {
    return this.campaigns.cancelPaper(ctx, id, body);
  }
}
