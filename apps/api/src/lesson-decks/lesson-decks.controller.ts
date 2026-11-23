import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  idOf,
  LessonDeckFileSchema,
  LessonDeckUploadedSchema,
  type UploadLessonDeck,
  UploadLessonDeckSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { LessonDecksService } from './lesson-decks.service';

const FileQuerySchema = z.object({ version: z.coerce.number().int().min(1).optional() });

/**
 * Presentations of «Lezioni» as files (LEZ-6): they live in the teacher's drawer (`drawer/items`,
 * genre `lesson_deck`); here a file comes in and goes out. Only the teacher who wrote it reads it.
 */
@ApiTags('lesson-decks')
@Controller('lesson-decks')
@UseGuards(SchoolContextGuard)
export class LessonDecksController {
  constructor(private readonly decks: LessonDecksService) {}

  /**
   * A file written elsewhere (offline, by an agent): with `deckId` and `basedOn` the next version
   * of that presentation, merged slide by slide (409 `drawer_version_conflict` with the fields to
   * choose); without, a new item of the drawer.
   */
  @Post('upload')
  @ApiOkResponse({ schema: openApiSchema(LessonDeckUploadedSchema) })
  upload(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(UploadLessonDeckSchema)) body: UploadLessonDeck,
  ) {
    return this.decks.upload(ctx, body);
  }

  /** The file of a version (the latest by default), with `deckId` and `basedOn` to come back. */
  @Get(':id/file')
  @ApiOkResponse({ schema: openApiSchema(LessonDeckFileSchema) })
  file(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('drawerItem'))) id: string,
    @Query(new ZodValidationPipe(FileQuerySchema)) query: z.infer<typeof FileQuerySchema>,
  ) {
    return this.decks.file(ctx, id, query.version);
  }
}
