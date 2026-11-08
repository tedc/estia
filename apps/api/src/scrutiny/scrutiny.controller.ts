import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CloseScrutiny,
  CloseScrutinySchema,
  idOf,
  type OpenScrutiny,
  OpenScrutinySchema,
  RecomputeScrutinyResultSchema,
  ScrutinySchema,
  ScrutinySummarySchema,
  type SetBehaviour,
  SetBehaviourSchema,
  type SetReligionJudgement,
  SetReligionJudgementSchema,
  type SetScrutinyGrade,
  SetScrutinyGradeSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { ScrutinyService } from './scrutiny.service';

const idPipe = new ZodValidationPipe(idOf('scrutiny'));

@ApiTags('scrutiny')
@Controller()
@UseGuards(SchoolContextGuard)
export class ScrutinyController {
  constructor(private readonly scrutiny: ScrutinyService) {}

  /** Opens the scrutinio and prefills every proposal from the period's grades. */
  @Post('scrutinies')
  open(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(OpenScrutinySchema)) body: OpenScrutiny,
  ) {
    return this.scrutiny.open(ctx, body);
  }

  @Get('classes/:id/scrutinies')
  @ApiOkResponse({ schema: openApiSchema(z.array(ScrutinySummarySchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
  ) {
    return this.scrutiny.list(ctx, id);
  }

  @Get('scrutinies/:id')
  @ApiOkResponse({ schema: openApiSchema(ScrutinySchema) })
  get(@CurrentSchool() ctx: SchoolContext, @Param('id', idPipe) id: string) {
    return this.scrutiny.get(ctx, id);
  }

  @Post('scrutinies/:id/grades')
  setGrade(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(SetScrutinyGradeSchema)) body: SetScrutinyGrade,
  ) {
    return this.scrutiny.setGrade(ctx, id, body);
  }

  @Post('scrutinies/:id/behaviour')
  setBehaviour(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(SetBehaviourSchema)) body: SetBehaviour,
  ) {
    return this.scrutiny.setBehaviour(ctx, id, body);
  }

  /** The council chair recalculates the proposals from the grades recorded since the opening. */
  @Post('scrutinies/:id/recompute')
  @ApiCreatedResponse({ schema: openApiSchema(RecomputeScrutinyResultSchema) })
  recompute(@CurrentSchool() ctx: SchoolContext, @Param('id', idPipe) id: string) {
    return this.scrutiny.recompute(ctx, id);
  }

  /** Religion or the alternative activity: a judgement of the school's scale (SCR-2). */
  @Post('scrutinies/:id/religion-judgements')
  setReligionJudgement(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(SetReligionJudgementSchema)) body: SetReligionJudgement,
  ) {
    return this.scrutiny.setReligionJudgement(ctx, id, body);
  }

  @Post('scrutinies/:id/close')
  close(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(CloseScrutinySchema)) body: CloseScrutiny,
  ) {
    return this.scrutiny.close(ctx, id, body);
  }
}
