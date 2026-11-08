import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type ConvocationAnswer,
  ConvocationAnswerResultSchema,
  ConvocationAnswerSchema,
  type ConvokeRequest,
  ConvokeRequestSchema,
  ConvokeResultSchema,
  type CreateHiringPost,
  CreateHiringPostSchema,
  HiringImportPreviewSchema,
  type HiringImportRequest,
  HiringImportRequestSchema,
  HiringImportResultSchema,
  HiringPostSchema,
  HiringRankingEntrySchema,
  HiringRankingSchema,
  idOf,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { StaffHiringService } from './staff-hiring.service';

const postId = new ZodValidationPipe(idOf('hiringPost'));
const convocationId = new ZodValidationPipe(idOf('hiringConvocation'));

/** Graduatorie d'istituto and convocations of substitutes (PERS-9): the office of the personnel. */
@ApiTags('staff-hiring')
@Controller()
@UseGuards(SchoolContextGuard)
export class StaffHiringController {
  constructor(private readonly hiring: StaffHiringService) {}

  /** What an import of rankings would do, without doing it. */
  @Post('hiring-rankings/preview')
  @ApiOkResponse({ schema: openApiSchema(HiringImportPreviewSchema) })
  preview(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(HiringImportRequestSchema)) body: HiringImportRequest,
  ) {
    return this.hiring.preview(ctx, body);
  }

  /** Each ranking in the file replaces the school's one; all or nothing. */
  @Post('hiring-rankings/import')
  @ApiOkResponse({ schema: openApiSchema(HiringImportResultSchema) })
  import(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(HiringImportRequestSchema)) body: HiringImportRequest,
  ) {
    return this.hiring.import(ctx, body);
  }

  @Get('hiring-rankings')
  @ApiOkResponse({ schema: openApiSchema(z.array(HiringRankingSchema)) })
  rankings(@CurrentSchool() ctx: SchoolContext) {
    return this.hiring.rankings(ctx);
  }

  /** The aspirants of one ranking, in order of band and position. */
  @Get('hiring-ranking-entries')
  @ApiOkResponse({ schema: openApiSchema(z.array(HiringRankingEntrySchema)) })
  entries(
    @CurrentSchool() ctx: SchoolContext,
    @Query('ranking', new ZodValidationPipe(z.string().min(1).max(20))) ranking: string,
  ) {
    return this.hiring.entries(ctx, ranking);
  }

  @Post('hiring-posts')
  createPost(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateHiringPostSchema)) body: CreateHiringPost,
  ) {
    return this.hiring.createPost(ctx, body);
  }

  @Get('hiring-posts')
  @ApiOkResponse({ schema: openApiSchema(z.array(HiringPostSchema)) })
  posts(@CurrentSchool() ctx: SchoolContext) {
    return this.hiring.posts(ctx);
  }

  @Post('hiring-posts/:id/cancel')
  cancelPost(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', postId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.hiring.cancelPost(ctx, id, body.reason);
  }

  /** Convokes the next aspirants by e-mail, with the school's deadline. */
  @Post('hiring-posts/:id/convoke')
  @ApiOkResponse({ schema: openApiSchema(ConvokeResultSchema) })
  convoke(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', postId) id: string,
    @Body(new ZodValidationPipe(ConvokeRequestSchema)) body: ConvokeRequest,
  ) {
    return this.hiring.convoke(ctx, id, body);
  }

  @Post('hiring-convocations/:id/withdraw')
  withdraw(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', convocationId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.hiring.withdraw(ctx, id, body.reason);
  }

  /** The answer of the aspirant; an acceptance hires (account, contract, protocol, cattedra). */
  @Post('hiring-convocations/:id/answer')
  @ApiOkResponse({ schema: openApiSchema(ConvocationAnswerResultSchema) })
  answer(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', convocationId) id: string,
    @Body(new ZodValidationPipe(ConvocationAnswerSchema)) body: ConvocationAnswer,
  ) {
    return this.hiring.answer(ctx, id, body);
  }
}
