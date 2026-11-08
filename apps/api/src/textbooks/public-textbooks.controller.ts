import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  MinistryCodeSchema,
  type PublicTextbooksQuery,
  PublicTextbooksQuerySchema,
  PublicTextbooksSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PublicTextbooksService } from './public-textbooks.service';

/**
 * The adopted books of a school by class, without signing in and without the school header,
 * found by the codice meccanografico (TXT-4): for families before enrolling and for booksellers.
 */
@ApiTags('public')
@Controller('public/schools/:ministryCode')
export class PublicTextbooksController {
  constructor(private readonly textbooks: PublicTextbooksService) {}

  /** The latest year with adopted books, or the one asked for (`schoolYearId`). */
  @Get('textbooks')
  @ApiOkResponse({ schema: openApiSchema(PublicTextbooksSchema) })
  lists(
    @Param('ministryCode', new ZodValidationPipe(MinistryCodeSchema)) code: string,
    @Query(new ZodValidationPipe(PublicTextbooksQuerySchema)) query: PublicTextbooksQuery,
  ) {
    return this.textbooks.lists(code, query);
  }
}
