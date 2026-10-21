import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  idOf,
  MinistryCodeSchema,
  PublicAlboSchema,
  type PublicNoticesQuery,
  PublicNoticesQuerySchema,
  PublicTransparencySchema,
} from '@registro/contracts';
import type { FastifyReply } from 'fastify';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PublicPagesService } from './public.service';

const ministryCode = new ZodValidationPipe(MinistryCodeSchema);
const attachmentId = new ZodValidationPipe(idOf('attachment'));

/**
 * The public pages of a school, without signing in and without the school header: the albo
 * online and Amministrazione trasparente, found by the codice meccanografico.
 */
@ApiTags('public')
@Controller('public/schools/:ministryCode')
export class PublicPagesController {
  constructor(private readonly pages: PublicPagesService) {}

  /** Acts in publication (`view=current`, the default) or in the historical archive. */
  @Get('notices')
  @ApiOkResponse({ schema: openApiSchema(PublicAlboSchema) })
  notices(
    @Param('ministryCode', ministryCode) code: string,
    @Query(new ZodValidationPipe(PublicNoticesQuerySchema)) query: PublicNoticesQuery,
  ) {
    return this.pages.albo(code, query);
  }

  @Get('transparency')
  @ApiOkResponse({ schema: openApiSchema(PublicTransparencySchema) })
  transparency(@Param('ministryCode', ministryCode) code: string) {
    return this.pages.transparency(code);
  }

  /** A published file: the document of an act in publication, or of a standing content. */
  @Get('files/:id')
  async file(
    @Param('ministryCode', ministryCode) code: string,
    @Param('id', attachmentId) id: string,
    @Res() reply: FastifyReply,
  ) {
    const { row, body } = await this.pages.file(code, id);
    await reply
      .header('content-type', row.contentType)
      .header('content-length', String(body.length))
      .header('x-content-type-options', 'nosniff')
      .header('cache-control', 'no-cache')
      .header('x-file-sha256', row.sha256)
      .header(
        'content-disposition',
        `attachment; filename="file"; filename*=UTF-8''${encodeURIComponent(row.filename)}`,
      )
      .send(body);
  }
}
