import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { idOf, StudentOverviewSchema } from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { StudentOverviewService } from './student-overview.service';

@ApiTags('students')
@Controller('students')
@UseGuards(SchoolContextGuard)
export class StudentsController {
  constructor(private readonly overview: StudentOverviewService) {}

  @Get(':id/overview')
  @ApiOkResponse({ schema: openApiSchema(StudentOverviewSchema) })
  getOverview(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
  ) {
    return this.overview.overview(ctx, id);
  }
}
