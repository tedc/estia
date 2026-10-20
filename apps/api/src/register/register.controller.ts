import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  type AcceptJustification,
  AcceptJustificationSchema,
  type CancelRequest,
  CancelRequestSchema,
  type CreateAttendanceEvent,
  CreateAttendanceEventSchema,
  type CreateGrade,
  CreateGradeSchema,
  type CreateJustification,
  CreateJustificationSchema,
  type CreateLesson,
  CreateLessonSchema,
  type CreateNote,
  CreateNoteSchema,
  DateSchema,
  idOf,
} from '@registro/contracts';
import { todayInItaly } from '../common/access';
import { badRequest } from '../common/api-errors';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { RegisterService } from './register.service';

const classIdPipe = new ZodValidationPipe(idOf('classGroup'));
const optionalDatePipe = new ZodValidationPipe(DateSchema.optional());
const cancelPipe = new ZodValidationPipe(CancelRequestSchema);
const MAX_RANGE_DAYS = 366;

@ApiTags('register')
@Controller()
@UseGuards(SchoolContextGuard)
export class RegisterController {
  constructor(private readonly register: RegisterService) {}

  @Get('classes/:id/lessons')
  listLessons(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', classIdPipe) id: string,
    @Query('from', optionalDatePipe) from?: string,
    @Query('to', optionalDatePipe) to?: string,
  ) {
    const range = dateRange(from, to);
    return this.register.listLessons(ctx, id, range.from, range.to);
  }

  @Post('lessons')
  createLesson(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateLessonSchema)) body: CreateLesson,
  ) {
    return this.register.createLesson(ctx, body);
  }

  @Post('lessons/:id/sign')
  signLesson(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('lesson'))) id: string,
  ) {
    return this.register.signLesson(ctx, id);
  }

  @Post('lessons/:id/cancel')
  cancelLesson(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('lesson'))) id: string,
    @Body(cancelPipe) body: CancelRequest,
  ) {
    return this.register.cancelLesson(ctx, id, body);
  }

  @Get('classes/:id/grades')
  listGrades(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', classIdPipe) id: string,
    @Query('subjectId', new ZodValidationPipe(idOf('subject').optional())) subjectId?: string,
  ) {
    return this.register.listGrades(ctx, id, subjectId);
  }

  @Post('grades')
  createGrade(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateGradeSchema)) body: CreateGrade,
  ) {
    return this.register.createGrade(ctx, body);
  }

  @Post('grades/:id/cancel')
  cancelGrade(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('grade'))) id: string,
    @Body(cancelPipe) body: CancelRequest,
  ) {
    return this.register.cancelGrade(ctx, id, body);
  }

  @Get('classes/:id/attendance')
  listAttendance(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', classIdPipe) id: string,
    @Query('from', optionalDatePipe) from?: string,
    @Query('to', optionalDatePipe) to?: string,
  ) {
    const range = dateRange(from, to);
    return this.register.listAttendance(ctx, id, range.from, range.to);
  }

  @Post('attendance-events')
  createAttendanceEvent(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateAttendanceEventSchema)) body: CreateAttendanceEvent,
  ) {
    return this.register.createAttendanceEvent(ctx, body);
  }

  @Post('attendance-events/:id/cancel')
  cancelAttendanceEvent(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('absence'))) id: string,
    @Body(cancelPipe) body: CancelRequest,
  ) {
    return this.register.cancelAttendanceEvent(ctx, id, body);
  }

  @Post('justifications')
  createJustification(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateJustificationSchema)) body: CreateJustification,
  ) {
    return this.register.createJustification(ctx, body);
  }

  @Post('justifications/:id/accept')
  acceptJustification(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('justification'))) id: string,
    @Body(new ZodValidationPipe(AcceptJustificationSchema)) body: AcceptJustification,
  ) {
    return this.register.acceptJustification(ctx, id, body);
  }

  @Get('classes/:id/notes')
  listNotes(@CurrentSchool() ctx: SchoolContext, @Param('id', classIdPipe) id: string) {
    return this.register.listNotes(ctx, id);
  }

  @Post('notes')
  createNote(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateNoteSchema)) body: CreateNote,
  ) {
    return this.register.createNote(ctx, body);
  }

  @Post('notes/:id/cancel')
  cancelNote(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('note'))) id: string,
    @Body(cancelPipe) body: CancelRequest,
  ) {
    return this.register.cancelNote(ctx, id, body);
  }
}

/** Defaults to today; refuses inverted or unbounded ranges. */
export function dateRange(
  from: string | undefined,
  to: string | undefined,
): { from: string; to: string } {
  const end = to ?? todayInItaly();
  const start = from ?? end;
  if (start > end) throw badRequest('invalid_range', '`from` deve precedere `to`.');
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000;
  if (days > MAX_RANGE_DAYS) throw badRequest('range_too_long', 'Intervallo massimo: un anno.');
  return { from: start, to: end };
}
