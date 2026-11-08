import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CreateNoteCategory,
  CreateNoteCategorySchema,
  idOf,
  NoteCategoryListSchema,
  type OrderNoteCategories,
  OrderNoteCategoriesSchema,
  type UpdateNoteCategory,
  UpdateNoteCategorySchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { NoteCategoriesService } from './note-categories.service';

const categoryId = new ZodValidationPipe(idOf('noteCategory'));

/** The school's own categories of note, in the order teachers see them. */
@ApiTags('register')
@Controller('note-categories')
@UseGuards(SchoolContextGuard)
export class NoteCategoriesController {
  constructor(private readonly categories: NoteCategoriesService) {}

  @Get()
  @ApiOkResponse({ schema: openApiSchema(NoteCategoryListSchema) })
  list(@CurrentSchool() ctx: SchoolContext) {
    return this.categories.list(ctx);
  }

  @Post()
  create(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateNoteCategorySchema)) body: CreateNoteCategory,
  ) {
    return this.categories.create(ctx, body);
  }

  /** Adds the suggested categories (disciplinare, didattica) the school does not have yet. */
  @Post('suggested')
  createSuggested(@CurrentSchool() ctx: SchoolContext) {
    return this.categories.createSuggested(ctx);
  }

  @Post('order')
  order(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(OrderNoteCategoriesSchema)) body: OrderNoteCategories,
  ) {
    return this.categories.order(ctx, body);
  }

  @Post(':id')
  update(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', categoryId) id: string,
    @Body(new ZodValidationPipe(UpdateNoteCategorySchema)) body: UpdateNoteCategory,
  ) {
    return this.categories.update(ctx, id, body);
  }

  @Post(':id/archive')
  archive(@CurrentSchool() ctx: SchoolContext, @Param('id', categoryId) id: string) {
    return this.categories.archive(ctx, id);
  }
}
