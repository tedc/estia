import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  ClassRulesSchema,
  idOf,
  type SchoolLevelOverridesInput,
  SchoolLevelOverridesSchema,
  SchoolLevelParamSchema,
  SchoolLevelRulesListSchema,
  SchoolLevelRulesViewSchema,
} from '@registro/contracts';
import type { SchoolLevel } from '@registro/domain';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { LevelRulesService } from './level-rules.service';

// Typed `string` for the OpenAPI document (a union type has no runtime metadata); the pipe
// lets only the school levels through.
const levelParam = new ZodValidationPipe(SchoolLevelParamSchema);

/**
 * The rules of each school level (ORD-3): the law's values with their norm, what the school
 * changed, and the rules of one class. Part of the school's parameters (`/school/...`).
 */
@ApiTags('school-settings')
@Controller()
@UseGuards(SchoolContextGuard)
export class LevelRulesController {
  constructor(private readonly levels: LevelRulesService) {}

  /** Every school level, with the rules that apply in the school and the law's beside them. */
  @Get('school/level-rules')
  @ApiOkResponse({ schema: openApiSchema(SchoolLevelRulesListSchema) })
  list(@CurrentSchool() ctx: SchoolContext) {
    return this.levels.list(ctx);
  }

  @Get('school/level-rules/:schoolLevel')
  @ApiOkResponse({ schema: openApiSchema(SchoolLevelRulesViewSchema) })
  one(@CurrentSchool() ctx: SchoolContext, @Param('schoolLevel', levelParam) level: string) {
    return this.levels.one(ctx, level as SchoolLevel);
  }

  /** Changed by the presidenza: only what the law leaves to the school (`changeable`). */
  @Post('school/level-rules/:schoolLevel')
  update(
    @CurrentSchool() ctx: SchoolContext,
    @Param('schoolLevel', levelParam) level: string,
    @Body(new ZodValidationPipe(SchoolLevelOverridesSchema)) body: SchoolLevelOverridesInput,
  ) {
    return this.levels.update(ctx, level as SchoolLevel, body);
  }

  /** «The rules of this class»: its level, its year, whether the year closes the level. */
  @Get('classes/:id/rules')
  @ApiOkResponse({ schema: openApiSchema(ClassRulesSchema) })
  classRules(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
  ) {
    return this.levels.classRules(ctx, id);
  }
}
