import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CreateDrawerItem,
  CreateDrawerItemSchema,
  type DescribeDrawerItem,
  DescribeDrawerItemSchema,
  DrawerItemListSchema,
  DrawerItemSchema,
  type DrawerListQuery,
  DrawerListQuerySchema,
  DrawerSavedSchema,
  DrawerVersionSchema,
  type DuplicateDrawerItem,
  DuplicateDrawerItemSchema,
  type GiveDrawerPaper,
  GiveDrawerPaperSchema,
  idOf,
  type NewDrawerVersion,
  NewDrawerVersionSchema,
  type WithdrawDrawerItem,
  WithdrawDrawerItemSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { DrawerService } from './drawer.service';

const itemId = new ZodValidationPipe(idOf('drawerItem'));
const versionNumber = new ZodValidationPipe(z.coerce.number().int().min(1));

/**
 * The teacher's drawer (TOOL-48): only the teacher who wrote an item reads it. Every write leaves
 * a line in `audit_log`; a save based on an old version answers 409 `drawer_version_conflict`.
 */
@ApiTags('drawer')
@Controller('drawer/items')
@UseGuards(SchoolContextGuard)
export class DrawerController {
  constructor(private readonly drawer: DrawerService) {}

  /** The teacher's items: words of the title, genre, folder (and below), class, template; pages. */
  @Get()
  @ApiOkResponse({ schema: openApiSchema(DrawerItemListSchema) })
  list(
    @CurrentSchool() ctx: SchoolContext,
    @Query(new ZodValidationPipe(DrawerListQuerySchema)) query: DrawerListQuery,
  ) {
    return this.drawer.list(ctx, query);
  }

  @Post()
  @ApiOkResponse({ schema: openApiSchema(DrawerSavedSchema) })
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateDrawerItemSchema)) body: CreateDrawerItem,
  ) {
    return this.drawer.create(ctx, body);
  }

  @Get(':id')
  @ApiOkResponse({ schema: openApiSchema(DrawerItemSchema) })
  get(@CurrentSchool() ctx: SchoolContext, @Param('id', itemId) id: string) {
    return this.drawer.get(ctx, id);
  }

  /** The latest version, with its content. */
  @Get(':id/versions/latest')
  @ApiOkResponse({ schema: openApiSchema(DrawerVersionSchema) })
  latest(@CurrentSchool() ctx: SchoolContext, @Param('id', itemId) id: string) {
    return this.drawer.version(ctx, id);
  }

  /** A version, the latest or an earlier one, with its content. */
  @Get(':id/versions/:version')
  @ApiOkResponse({ schema: openApiSchema(DrawerVersionSchema) })
  version(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', itemId) id: string,
    @Param('version', versionNumber) version: number,
  ) {
    return this.drawer.version(ctx, id, version);
  }

  @Post(':id/versions')
  @ApiOkResponse({ schema: openApiSchema(DrawerSavedSchema) })
  newVersion(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', itemId) id: string,
    @Body(new ZodValidationPipe(NewDrawerVersionSchema)) body: NewDrawerVersion,
  ) {
    return this.drawer.newVersion(ctx, id, body);
  }

  @Post(':id/describe')
  describe(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', itemId) id: string,
    @Body(new ZodValidationPipe(DescribeDrawerItemSchema)) body: DescribeDrawerItem,
  ) {
    return this.drawer.describe(ctx, id, body);
  }

  @Post(':id/duplicate')
  @ApiOkResponse({ schema: openApiSchema(DrawerSavedSchema) })
  duplicate(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', itemId) id: string,
    @Body(new ZodValidationPipe(DuplicateDrawerItemSchema)) body: DuplicateDrawerItem,
  ) {
    return this.drawer.duplicate(ctx, id, body);
  }

  @Post(':id/withdraw')
  withdraw(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', itemId) id: string,
    @Body(new ZodValidationPipe(WithdrawDrawerItemSchema)) body: WithdrawDrawerItem,
  ) {
    return this.drawer.withdraw(ctx, id, body);
  }

  /** A version of a test paper becomes the paper of a planned assessment (PRV-1). */
  @Post(':id/versions/:version/assessment-paper')
  givePaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', itemId) id: string,
    @Param('version', versionNumber) version: number,
    @Body(new ZodValidationPipe(GiveDrawerPaperSchema)) body: GiveDrawerPaper,
  ) {
    return this.drawer.givePaper(ctx, id, version, body);
  }
}
