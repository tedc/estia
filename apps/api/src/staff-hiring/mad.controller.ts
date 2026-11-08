import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AnswerMadConvocation,
  AnswerMadConvocationSchema,
  type CancelRequest,
  CancelRequestSchema,
  ConfirmedMadSchema,
  type ConfirmMad,
  ConfirmMadSchema,
  ConvokedMadSchema,
  type ConvokeMad,
  ConvokeMadSchema,
  idOf,
  MadApplicationSchema,
  type MadListQuery,
  MadListQuerySchema,
  MinistryCodeSchema,
  PublicMadFormSchema,
  type SubmitMad,
  SubmitMadSchema,
  SubmittedMadSchema,
  type UploadMadCurriculumQuery,
  UploadMadCurriculumQuerySchema,
} from '@registro/contracts';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { MadService } from './mad.service';
import { MadPublicService } from './mad-public.service';

const ministryCode = new ZodValidationPipe(MinistryCodeSchema);
const applicationId = new ZodValidationPipe(idOf('madApplication'));
const convocationId = new ZodValidationPipe(idOf('madConvocation'));

/**
 * The public form of the messe a disposizione (PERS-10), without signing in: what the school
 * asks, the submission, the curriculum, the confirmation from the e-mail.
 */
@ApiTags('public')
@Controller('public/schools/:ministryCode/mad')
export class MadPublicController {
  constructor(private readonly mad: MadPublicService) {}

  @Get()
  @ApiOkResponse({ schema: openApiSchema(PublicMadFormSchema) })
  form(@Param('ministryCode', ministryCode) code: string) {
    return this.mad.form(code);
  }

  @Post()
  @ApiOkResponse({ schema: openApiSchema(SubmittedMadSchema) })
  submit(
    @Param('ministryCode', ministryCode) code: string,
    @Body(new ZodValidationPipe(SubmitMadSchema)) body: SubmitMad,
  ) {
    return this.mad.submit(code, body);
  }

  /** The bytes as `application/octet-stream`, with the key of the submission. */
  @Post(':id/curriculum')
  uploadCurriculum(
    @Param('ministryCode', ministryCode) code: string,
    @Param('id', applicationId) id: string,
    @Query(new ZodValidationPipe(UploadMadCurriculumQuerySchema)) query: UploadMadCurriculumQuery,
    @Body() body: unknown,
  ) {
    return this.mad.uploadCurriculum(code, id, query, body);
  }

  @Post(':id/confirm')
  @ApiOkResponse({ schema: openApiSchema(ConfirmedMadSchema) })
  confirm(
    @Param('ministryCode', ministryCode) code: string,
    @Param('id', applicationId) id: string,
    @Body(new ZodValidationPipe(ConfirmMadSchema)) body: ConfirmMad,
  ) {
    return this.mad.confirm(code, id, body);
  }
}

/** The messe a disposizione for the office of the personnel (`staff.admin`). */
@ApiTags('staff-hiring')
@Controller('mad')
@UseGuards(SchoolContextGuard)
export class MadController {
  constructor(private readonly mad: MadService) {}

  /** Valid offers (`state=active`, the default), of one classe di concorso with `post`. */
  @Get('applications')
  @ApiOkResponse({ schema: openApiSchema(z.array(MadApplicationSchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(MadListQuerySchema)) query: MadListQuery,
  ) {
    return this.mad.list(ctx, query);
  }

  @Get('applications/:id/curriculum')
  async curriculum(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', applicationId) id: string,
    @Res() reply: FastifyReply,
  ) {
    const file = await this.mad.curriculum(ctx, id);
    await reply
      .header('content-type', file.contentType)
      .header('content-length', String(file.body.length))
      .header('x-content-type-options', 'nosniff')
      .header('cache-control', 'private, no-store')
      .header(
        'content-disposition',
        `attachment; filename="curriculum"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
      )
      .send(file.body);
  }

  @Post('applications/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', applicationId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.mad.cancel(ctx, id, body.reason);
  }

  @Post('convocations')
  @ApiOkResponse({ schema: openApiSchema(ConvokedMadSchema) })
  convoke(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ConvokeMadSchema)) body: ConvokeMad,
  ) {
    return this.mad.convoke(ctx, body);
  }

  @Post('convocations/:id/answer')
  answer(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', convocationId) id: string,
    @Body(new ZodValidationPipe(AnswerMadConvocationSchema)) body: AnswerMadConvocation,
  ) {
    return this.mad.answer(ctx, id, body);
  }

  @Post('convocations/:id/withdraw')
  withdraw(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', convocationId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.mad.withdraw(ctx, id, body.reason);
  }
}
