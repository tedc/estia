import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  AdoptionSchema,
  type CancelRequest,
  CancelRequestSchema,
  ClassBookListSchema,
  type DecideAdoption,
  DecideAdoptionSchema,
  idOf,
  type ProposeAdoption,
  ProposeAdoptionSchema,
  TextbookCostsSchema,
} from '@registro/contracts';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { TextbooksService } from './textbooks.service';

const adoptionId = new ZodValidationPipe(idOf('textbookAdoption'));

@ApiTags('textbooks')
@Controller()
@UseGuards(SchoolContextGuard)
export class TextbooksController {
  constructor(private readonly textbooks: TextbooksService) {}

  @Post('textbook-adoptions')
  propose(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(ProposeAdoptionSchema)) body: ProposeAdoption,
  ) {
    return this.textbooks.propose(ctx, body);
  }

  @Get('textbook-adoptions')
  @ApiOkResponse({ schema: openApiSchema(z.array(AdoptionSchema)) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
  ) {
    return this.textbooks.list(ctx, schoolYearId);
  }

  /** The cost of the books of each class of a year against the caps, proposals included. */
  @Get('textbook-adoptions/costs')
  @ApiOkResponse({ schema: openApiSchema(TextbookCostsSchema) })
  costs(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
  ) {
    return this.textbooks.costs(ctx, schoolYearId);
  }

  /**
   * The adopted books of a year as CSV for booksellers, publishers and the communication of the
   * adoptions, with the separator the school chose (`/school/textbook-publication-settings`).
   */
  @Get('textbook-adoptions/export')
  @ApiProduces('text/csv')
  async export(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
    @Res() reply: FastifyReply,
  ) {
    const { csv, filename } = await this.textbooks.exportCsv(ctx, schoolYearId);
    await reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('cache-control', 'private, no-store')
      .header('content-disposition', `attachment; filename="${filename}"`)
      .send(csv);
  }

  /** The decision of the teachers' board, recorded by the presidenza. */
  @Post('textbook-adoptions/:id/decide')
  decide(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', adoptionId) id: string,
    @Body(new ZodValidationPipe(DecideAdoptionSchema)) body: DecideAdoption,
  ) {
    return this.textbooks.decide(ctx, id, body);
  }

  @Post('textbook-adoptions/:id/withdraw')
  withdraw(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', adoptionId) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.textbooks.withdraw(ctx, id, body);
  }

  @Get('classes/:id/textbooks')
  @ApiOkResponse({ schema: openApiSchema(ClassBookListSchema) })
  forClass(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
  ) {
    return this.textbooks.forClass(ctx, id);
  }
}
