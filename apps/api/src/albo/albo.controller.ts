import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AddTransparencySection,
  AddTransparencySectionSchema,
  type CancelRequest,
  CancelRequestSchema,
  CreatedResponseSchema,
  idOf,
  LoadedSectionsSchema,
  type NoticeListQuery,
  NoticeListQuerySchema,
  NoticeSchema,
  PublicationReportSchema,
  PublishedNoticeSchema,
  type PublishNotice,
  PublishNoticeSchema,
  type PublishTransparencyItem,
  PublishTransparencyItemSchema,
  type TransparencyItemListQuery,
  TransparencyItemListQuerySchema,
  TransparencyItemSchema,
  TransparencySectionSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { AlboService } from './albo.service';
import { TransparencyService } from './transparency.service';

const noticeId = new ZodValidationPipe(idOf('publicNotice'));
const sectionId = new ZodValidationPipe(idOf('transparencySection'));
const itemId = new ZodValidationPipe(idOf('transparencyItem'));

@ApiTags('albo')
@Controller()
@UseGuards(SchoolContextGuard)
export class AlboController {
  constructor(
    private readonly albo: AlboService,
    private readonly transparency: TransparencyService,
  ) {}

  /** Publishes an act: the next number of the year and its period of publication. */
  @Post('albo/notices')
  @ApiOkResponse({ schema: openApiSchema(PublishedNoticeSchema) })
  publish(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PublishNoticeSchema)) body: PublishNotice,
  ) {
    return this.albo.publish(ctx, body);
  }

  /** An approved deliberation on the albo in one step, with its text as the document. */
  @Post('albo/deliberations/:id')
  publishDeliberation(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('deliberation'))) id: string,
  ) {
    return this.albo.publishDeliberation(ctx, id);
  }

  @Get('albo/notices')
  @ApiOkResponse({ schema: openApiSchema(z.array(NoticeSchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(NoticeListQuerySchema)) query: NoticeListQuery,
  ) {
    return this.albo.list(ctx, query);
  }

  @Get('albo/notices/:id')
  @ApiOkResponse({ schema: openApiSchema(NoticeSchema) })
  notice(@CurrentSchool() ctx: SchoolContext, @Param('id', noticeId) id: string) {
    return this.albo.notice(ctx, id);
  }

  /** The referto di avvenuta pubblicazione, once the period has ended. */
  @Get('albo/notices/:id/report')
  @ApiOkResponse({ schema: openApiSchema(PublicationReportSchema) })
  report(@CurrentSchool() ctx: SchoolContext, @Param('id', noticeId) id: string) {
    return this.albo.report(ctx, id);
  }

  /** Annulled with a reason; the act stays on the albo, marked as annulled. */
  @Post('albo/notices/:id/cancel')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', noticeId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.albo.cancel(ctx, id, body);
  }

  @Get('transparency/sections')
  @ApiOkResponse({ schema: openApiSchema(z.array(TransparencySectionSchema)) })
  sections(@CurrentSchool() ctx: SchoolContext) {
    return this.transparency.sections(ctx);
  }

  @Post('transparency/sections')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  addSection(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(AddTransparencySectionSchema)) body: AddTransparencySection,
  ) {
    return this.transparency.addSection(ctx, body);
  }

  /** Loads the default sections (D.Lgs. 33/2013): only the paths the school does not have. */
  @Post('transparency/sections/defaults')
  @ApiOkResponse({ schema: openApiSchema(LoadedSectionsSchema) })
  loadDefaults(@CurrentSchool() ctx: SchoolContext) {
    return this.transparency.loadDefaults(ctx);
  }

  @Post('transparency/sections/:id/retire')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  retireSection(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', sectionId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.transparency.retireSection(ctx, id, body);
  }

  @Get('transparency/items')
  @ApiOkResponse({ schema: openApiSchema(z.array(TransparencyItemSchema)) })
  items(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(TransparencyItemListQuerySchema)) query: TransparencyItemListQuery,
  ) {
    return this.transparency.items(ctx, query);
  }

  /** Publishes a content in a section, possibly replacing an older one. */
  @Post('transparency/items')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  publishItem(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PublishTransparencyItemSchema)) body: PublishTransparencyItem,
  ) {
    return this.transparency.publish(ctx, body);
  }

  @Post('transparency/items/:id/withdraw')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  withdrawItem(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', itemId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.transparency.withdraw(ctx, id, body);
  }
}
