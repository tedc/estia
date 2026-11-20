import { Body, Controller, Get, Header, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  CoverSheetCodeSchema,
  CoverSheetLinkListSchema,
  type CoverSheetQuery,
  CoverSheetQuerySchema,
  CoverSheetSchema,
  idOf,
  type MarkSupervision,
  MarkSupervisionSchema,
  MinistryCodeSchema,
  type RotateCoverSheetLink,
  RotateCoverSheetLinkSchema,
  RotatedCoverSheetLinkSchema,
} from '@registro/contracts';
import { todayInItaly } from '../common/access';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { CoverSheetService } from './cover-sheet.service';

const cancelBody = new ZodValidationPipe(CancelRequestSchema);

/**
 * The day's cover sheet of the ATA personnel (SUB-9): read only, for the profiles the school
 * chooses; «classe vigilata da me»; the links per plesso for the porter's phone.
 */
@ApiTags('cover')
@Controller('cover-sheet')
@UseGuards(SchoolContextGuard)
export class CoverSheetController {
  constructor(private readonly sheets: CoverSheetService) {}

  /** The sheet of `date` (today) for `campusId` (the reader's plesso). */
  @Get()
  @ApiOkResponse({ schema: openApiSchema(CoverSheetSchema) })
  sheet(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(CoverSheetQuerySchema)) query: CoverSheetQuery,
  ) {
    return this.sheets.sheet(ctx, query.date ?? todayInItaly(), query.campusId ?? null);
  }

  @Post('supervisions')
  markSupervision(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(MarkSupervisionSchema)) body: MarkSupervision,
  ) {
    return this.sheets.markSupervision(ctx, body);
  }

  @Post('supervisions/:id/cancel')
  cancelSupervision(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('coverSupervision'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.sheets.cancelSupervision(ctx, id, body.reason);
  }

  /** The links of the plessi, for the presidenza: never their code. */
  @Get('links')
  @ApiOkResponse({ schema: openApiSchema(CoverSheetLinkListSchema) })
  links(@CurrentSchool() ctx: SchoolContext) {
    return this.sheets.links(ctx);
  }

  /** A new code for the plesso: the old link stops working. The code is shown this once. */
  @Post('links')
  @ApiOkResponse({ schema: openApiSchema(RotatedCoverSheetLinkSchema) })
  rotateLink(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(RotateCoverSheetLinkSchema)) body: RotateCoverSheetLink,
  ) {
    return this.sheets.rotateLink(ctx, body.campusId);
  }

  @Post('links/:id/cancel')
  cancelLink(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('coverSheetLink'))) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.sheets.cancelLink(ctx, id, body.reason);
  }
}

/**
 * The sheet of today from the link of a plesso, without signing in (the porter's phone): found by
 * the codice meccanografico and the code. Rate limited as every `/public/` route (`main.ts`).
 */
@ApiTags('public')
@Controller('public/schools/:ministryCode/cover-sheet')
export class CoverSheetPublicController {
  constructor(private readonly sheets: CoverSheetService) {}

  @Get(':code')
  @Header('cache-control', 'no-store')
  @Header('referrer-policy', 'no-referrer')
  @ApiOkResponse({ schema: openApiSchema(CoverSheetSchema) })
  sheet(
    @Param('ministryCode', new ZodValidationPipe(MinistryCodeSchema)) ministryCode: string,
    @Param('code', new ZodValidationPipe(CoverSheetCodeSchema)) code: string,
  ) {
    return this.sheets.publicSheet(ministryCode, code);
  }
}
