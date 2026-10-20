import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  type AddMember,
  AddMemberSchema,
  type CreateEnrollment,
  CreateEnrollmentSchema,
  type CreateGuardianship,
  CreateGuardianshipSchema,
  type CreateStudent,
  CreateStudentSchema,
  DateSchema,
  type EndEnrollment,
  EndEnrollmentSchema,
  idOf,
} from '@registro/contracts';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { PeopleService } from './people.service';

@ApiTags('people')
@Controller()
@UseGuards(SchoolContextGuard)
export class PeopleController {
  constructor(private readonly people: PeopleService) {}

  @Get('members')
  listMembers(@CurrentSchool() ctx: SchoolContext) {
    return this.people.listMembers(ctx);
  }

  @Post('members')
  addMember(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(AddMemberSchema)) body: AddMember,
  ) {
    return this.people.addMember(ctx, body);
  }

  @Get('students')
  listStudents(@CurrentSchool() ctx: SchoolContext) {
    return this.people.listStudents(ctx);
  }

  @Post('students')
  createStudent(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateStudentSchema)) body: CreateStudent,
  ) {
    return this.people.createStudent(ctx, body);
  }

  @Get('classes/:id/enrollments')
  listClassEnrollments(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Query('date', new ZodValidationPipe(DateSchema.optional())) date?: string,
  ) {
    return this.people.listClassEnrollments(ctx, id, date);
  }

  @Post('enrollments')
  createEnrollment(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateEnrollmentSchema)) body: CreateEnrollment,
  ) {
    return this.people.createEnrollment(ctx, body);
  }

  @Post('enrollments/:id/end')
  endEnrollment(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('enrollment'))) id: string,
    @Body(new ZodValidationPipe(EndEnrollmentSchema)) body: EndEnrollment,
  ) {
    return this.people.endEnrollment(ctx, id, body);
  }

  @Post('guardianships')
  createGuardianship(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateGuardianshipSchema)) body: CreateGuardianship,
  ) {
    return this.people.createGuardianship(ctx, body);
  }
}
