import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  type CancelRequest,
  CancelRequestSchema,
  idOf,
  type RecordPaperCommitment,
  RecordPaperCommitmentSchema,
} from '@registro/contracts';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { TripCommitmentsService } from './trip-commitments.service';

const companionId = new ZodValidationPipe(idOf('tripCompanion'));
const cancelBody = new ZodValidationPipe(CancelRequestSchema);

/** The duty of supervision of the companions (HYB-2): in the register or on the signed sheet. */
@ApiTags('trips')
@Controller('trip-companions/:id')
@UseGuards(SchoolContextGuard)
export class TripCommitmentsController {
  constructor(private readonly commitments: TripCommitmentsService) {}

  /** The companion takes on the duty of supervision with a tap. */
  @Post('commitment')
  commit(@CurrentSchool() ctx: SchoolContext, @Param('id', companionId) id: string) {
    return this.commitments.commit(ctx, id);
  }

  /** The companion withdraws it, with a reason, before the approval. */
  @Post('commitment/withdraw')
  withdraw(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', companionId) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.commitments.withdraw(ctx, id, body);
  }

  /** The office records the sheet the companion signed. */
  @Post('paper-commitment')
  recordPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', companionId) id: string,
    @Body(new ZodValidationPipe(RecordPaperCommitmentSchema)) body: RecordPaperCommitment,
  ) {
    return this.commitments.recordPaper(ctx, id, body);
  }

  /** A sheet recorded by mistake: cancelled with a reason. */
  @Post('paper-commitment/cancel')
  cancelPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', companionId) id: string,
    @Body(cancelBody) body: CancelRequest,
  ) {
    return this.commitments.cancelPaper(ctx, id, body);
  }
}
