import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  type DeclareRecoveryOptOut,
  DeclareRecoveryOptOutSchema,
  idOf,
} from '@registro/contracts';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { RecoveryOptOutService } from './recovery-opt-out.service';

/** The family declares it will not use the recovery course of a debt (REC-2). */
@ApiTags('support')
@Controller()
@UseGuards(SchoolContextGuard)
export class RecoveryOptOutController {
  constructor(private readonly optOuts: RecoveryOptOutService) {}

  @Post('scrutiny-debts/:id/opt-out')
  declare(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('scrutinyDebt'))) id: string,
    @Body(new ZodValidationPipe(DeclareRecoveryOptOutSchema)) body: DeclareRecoveryOptOut,
  ) {
    return this.optOuts.declare(ctx, id, body);
  }

  @Post('recovery-opt-outs/:id/cancel')
  cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('recoveryOptOut'))) id: string,
    @Body(new ZodValidationPipe(CancelRequestSchema)) body: CancelRequest,
  ) {
    return this.optOuts.cancel(ctx, id, body);
  }
}
