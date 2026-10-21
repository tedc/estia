import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  AdhesionReceiptSchema,
  AdhesionsSchema,
  type AnswerAdhesion,
  AnswerAdhesionSchema,
  CircularDraftSchema,
  CommunicationSchema,
  CreatedResponseSchema,
  type DraftCircular,
  DraftCircularSchema,
  idOf,
  type PublishCircular,
  PublishCircularSchema,
  PublishedCircularSchema,
  RemindedSchema,
  type StrikeNoticeRequest,
  StrikeNoticeRequestSchema,
  StrikeNoticesSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { CircularsService } from './circulars.service';

const idPipe = new ZodValidationPipe(idOf('communication'));

@ApiTags('communications')
@Controller()
@UseGuards(SchoolContextGuard)
export class CircularsController {
  constructor(private readonly circulars: CircularsService) {}

  /** A draft of the office, for the principal to sign. */
  @Post('circulars')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  draft(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(DraftCircularSchema)) body: DraftCircular,
  ) {
    return this.circulars.draft(ctx, body);
  }

  @Get('circulars/drafts')
  @ApiOkResponse({ schema: openApiSchema(z.array(CircularDraftSchema)) })
  drafts(@CurrentSchool() ctx: SchoolContext) {
    return this.circulars.drafts(ctx);
  }

  /** The numbered circulars of a school year. */
  @Get('circulars')
  @ApiOkResponse({ schema: openApiSchema(z.array(CommunicationSchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
  ) {
    return this.circulars.list(ctx, schoolYearId);
  }

  /** Signed and published by the principal: numbered, sent to the recipients. */
  @Post('circulars/:id/publish')
  @ApiOkResponse({ schema: openApiSchema(PublishedCircularSchema) })
  publish(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(PublishCircularSchema)) body: PublishCircular,
  ) {
    return this.circulars.publish(ctx, id, body ?? {});
  }

  /** The signed-in recipient's adhesion (for a strike: join, not join, undecided). */
  @Post('communications/:id/adhesion')
  @ApiOkResponse({ schema: openApiSchema(AdhesionReceiptSchema) })
  answer(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(AnswerAdhesionSchema)) body: AnswerAdhesion,
  ) {
    return this.circulars.answer(ctx, id, body);
  }

  @Get('communications/:id/adhesions')
  @ApiOkResponse({ schema: openApiSchema(AdhesionsSchema) })
  adhesions(@CurrentSchool() ctx: SchoolContext, @Param('id', idPipe) id: string) {
    return this.circulars.adhesions(ctx, id);
  }

  /** After a strike circular: the hours not guaranteed, to the families of each class touched. */
  @Post('communications/:id/strike-notice')
  @ApiOkResponse({ schema: openApiSchema(StrikeNoticesSchema) })
  strikeNotice(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(StrikeNoticeRequestSchema)) body: StrikeNoticeRequest,
  ) {
    return this.circulars.strikeNotice(ctx, id, body);
  }

  /** A reminder to whoever has not acknowledged yet. */
  @Post('communications/:id/remind')
  @ApiOkResponse({ schema: openApiSchema(RemindedSchema) })
  remind(@CurrentSchool() ctx: SchoolContext, @Param('id', idPipe) id: string) {
    return this.circulars.remind(ctx, id);
  }
}
