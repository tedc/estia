import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  AvailabilityTypeListSchema,
  idOf,
  type OrderAvailabilityTypes,
  OrderAvailabilityTypesSchema,
  type SaveAvailabilityType,
  SaveAvailabilityTypeSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { AvailabilityTypesService } from './availability-types.service';

const typeId = new ZodValidationPipe(idOf('availabilityType'));
const saveBody = new ZodValidationPipe(SaveAvailabilityTypeSchema);

/** The school's own types of hour at disposal, in the order the cover dashboard uses. */
@ApiTags('cover')
@Controller('availability-types')
@UseGuards(SchoolContextGuard)
export class AvailabilityTypesController {
  constructor(private readonly types: AvailabilityTypesService) {}

  @Get()
  @ApiOkResponse({ schema: openApiSchema(AvailabilityTypeListSchema) })
  list(@CurrentSchool() ctx: SchoolContext) {
    return this.types.list(ctx);
  }

  @Post()
  create(@CurrentSchool() ctx: SchoolContext, @Body(saveBody) body: SaveAvailabilityType) {
    return this.types.create(ctx, body);
  }

  /** Adds the suggested types the school does not have yet. */
  @Post('suggested')
  createSuggested(@CurrentSchool() ctx: SchoolContext) {
    return this.types.createSuggested(ctx);
  }

  @Post('order')
  order(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(OrderAvailabilityTypesSchema)) body: OrderAvailabilityTypes,
  ) {
    return this.types.order(ctx, body);
  }

  @Post(':id')
  rename(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', typeId) id: string,
    @Body(saveBody) body: SaveAvailabilityType,
  ) {
    return this.types.rename(ctx, id, body);
  }

  @Post(':id/archive')
  archive(@CurrentSchool() ctx: SchoolContext, @Param('id', typeId) id: string) {
    return this.types.archive(ctx, id);
  }
}
