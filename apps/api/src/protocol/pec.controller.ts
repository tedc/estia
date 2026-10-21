import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type PecFetch,
  PecFetchedSchema,
  PecFetchSchema,
  type PecSend,
  PecSendSchema,
  PecSentSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { PecService } from './pec.service';

@ApiTags('protocol')
@Controller()
@UseGuards(SchoolContextGuard)
export class PecController {
  constructor(private readonly pec: PecService) {}

  /** Protocols the PEC messages received and not protocolled yet. */
  @Post('protocol/pec/fetch')
  @HttpCode(200)
  @ApiOkResponse({ schema: openApiSchema(PecFetchedSchema) })
  fetch(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PecFetchSchema)) body: PecFetch,
  ) {
    return this.pec.fetch(ctx, body);
  }

  /** Sends a PEC and protocols it outgoing. */
  @Post('protocol/pec/send')
  @ApiOkResponse({ schema: openApiSchema(PecSentSchema) })
  send(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PecSendSchema)) body: PecSend,
  ) {
    return this.pec.send(ctx, body);
  }
}
