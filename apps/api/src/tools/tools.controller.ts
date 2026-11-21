import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ToolListSchema } from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { ToolsService } from './tools.service';

/** The page «Strumenti» of the register (TOOL-3): the tools of the school and the own accesses. */
@ApiTags('client-access')
@Controller('tools')
@UseGuards(SchoolContextGuard)
export class ToolsController {
  constructor(private readonly tools: ToolsService) {}

  @Get()
  @ApiOkResponse({ schema: openApiSchema(ToolListSchema) })
  list(@CurrentSchool() ctx: SchoolContext) {
    return this.tools.list(ctx);
  }
}
