import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  type AcceptJustification,
  AcceptJustificationSchema,
  type CancelRequest,
  CancelRequestSchema,
  type CorrectTopic,
  CorrectTopicSchema,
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
import { dateRange } from '../common/dates';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { RegisterService } from './register.service';

const classIdPipe = new ZodValidationPipe(idOf('classGroup'));
const optionalDatePipe = new ZodValidationPipe(DateSchema.optional());
const cancelPipe = new ZodValidationPipe(CancelRequestSchema);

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

  /** Who signed the lesson corrects its topic within the school's window; the old text is kept. */
  @Post('lessons/:id/topic')
  correctTopic(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('lesson'))) id: string,
    @Body(new ZodValidationPipe(CorrectTopicSchema)) body: CorrectTopic,
  ) {
    return this.register.correctTopic(ctx, id, body);
  }

  @Post('lessons/:id/cancel')
  cancelLesson(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('lesson'))) id: string,
    @Body(cancelPipe) body: CancelRequest,
  ) {
    return this.register.cancelLesson(ctx, id, body);
  }

  @Post('homework-assignments/:id/cancel')
  cancelAssignment(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('homeworkAssignment'))) id: string,
    @Body(cancelPipe) body: CancelRequest,
  ) {
    return this.register.cancelAssignment(ctx, id, body);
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

  /** A justification cancelled with a reason (HYB-4): a paper one recorded by mistake. */
  @Post('justifications/:id/cancel')
  cancelJustification(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('justification'))) id: string,
    @Body(cancelPipe) body: CancelRequest,
  ) {
    return this.register.cancelJustification(ctx, id, body);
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
