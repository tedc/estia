import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type GradeSettings,
  GradeSettingsSchema,
  type SignInSettings,
  SignInSettingsSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { SchoolSettingsService } from './school-settings.service';

@ApiTags('school-settings')
@Controller('school')
@UseGuards(SchoolContextGuard)
export class SchoolSettingsController {
  constructor(private readonly settings: SchoolSettingsService) {}

  /** The grade criteria of the school: the pass mark of averages during the year. */
  @Get('grade-settings')
  @ApiOkResponse({ schema: openApiSchema(GradeSettingsSchema) })
  grades(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.grades(ctx);
  }

  /** Changed by the presidenza, after the collegio docenti decides. */
  @Post('grade-settings')
  updateGrades(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(GradeSettingsSchema)) body: GradeSettings,
  ) {
    return this.settings.updateGrades(ctx, body);
  }

  /** The roles that sign in only with SPID or CIE here (no school password). */
  @Get('sign-in-settings')
  @ApiOkResponse({ schema: openApiSchema(SignInSettingsSchema) })
  signIn(@CurrentSchool() ctx: SchoolContext) {
    return this.settings.signIn(ctx);
  }

  @Post('sign-in-settings')
  updateSignIn(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SignInSettingsSchema)) body: SignInSettings,
  ) {
    return this.settings.updateSignIn(ctx, body);
  }
}
