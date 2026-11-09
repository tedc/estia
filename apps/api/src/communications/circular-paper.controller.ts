import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  CircularSheetSchema,
  CreatedResponseSchema,
  idOf,
  type PaperAdhesionsRequest,
  PaperAdhesionsRequestSchema,
  PaperAdhesionsResultSchema,
  type PaperReadsRequest,
  PaperReadsRequestSchema,
  PaperReadsResultSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { CircularPaperService } from './circular-paper.service';

const idPipe = new ZodValidationPipe(idOf('communication'));
const userPipe = new ZodValidationPipe(idOf('user'));

/** Circulars between paper and register (HYB-3): the signed sheet, recorded by the office. */
@ApiTags('communications')
@Controller('communications/:id')
@UseGuards(SchoolContextGuard)
export class CircularPaperController {
  constructor(private readonly paper: CircularPaperService) {}

  /** The printable sheet: text, number, recipients, the columns the school's choice asks for. */
  @Get('sheet')
  @ApiOkResponse({ schema: openApiSchema(CircularSheetSchema) })
  sheet(@CurrentSchool() ctx: SchoolContext, @Param('id', idPipe) id: string) {
    return this.paper.sheet(ctx, id);
  }

  /** «Firmato sul foglio» for one or more recipients. */
  @Post('paper-reads')
  @ApiOkResponse({ schema: openApiSchema(PaperReadsResultSchema) })
  markRead(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(PaperReadsRequestSchema)) body: PaperReadsRequest,
  ) {
    return this.paper.markRead(ctx, id, body);
  }

  /** A wrong «firmato sul foglio», cancelled with a reason. */
  @Post('paper-reads/:userId/cancel')
  @ApiOkResponse({ schema: openApiSchema(CreatedResponseSchema) })
  cancelRead(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', idPipe) id: string,
    @Param('userId', userPipe) userId: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.paper.cancelRead(ctx, id, userId, body);
  }

  /** Adhesions collected on the paper sheet (for a strike: aderisco, non aderisco, non ho deciso). */
  @Post('paper-adhesions')
  @ApiOkResponse({ schema: openApiSchema(PaperAdhesionsResultSchema) })
  recordAdhesions(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(PaperAdhesionsRequestSchema)) body: PaperAdhesionsRequest,
  ) {
    return this.paper.recordAdhesions(ctx, id, body);
  }
}
