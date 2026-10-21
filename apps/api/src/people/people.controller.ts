import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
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
  type LinkStudentAccount,
  LinkStudentAccountSchema,
  type PrincipalHandover,
  PrincipalHandoverSchema,
  type SetMemberCampus,
  SetMemberCampusSchema,
  type SetStudentTaxCode,
  SetStudentTaxCodeSchema,
  StudentAccountSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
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

  /** The personnel only: teachers, ATA, presidenza and referents, without families and students. */
  @Get('staff-members')
  listStaff(@CurrentSchool() ctx: SchoolContext) {
    return this.people.listStaff(ctx);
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

  /** Links the student to the account they sign in with (SPID or CIE): the office only. */
  @Post('students/:id/account')
  @ApiOkResponse({ schema: openApiSchema(StudentAccountSchema) })
  linkStudentAccount(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
    @Body(new ZodValidationPipe(LinkStudentAccountSchema)) body: LinkStudentAccount,
  ) {
    return this.people.linkStudentAccount(ctx, id, body);
  }

  /** Adds or corrects the student's codice fiscale (the office), with the reason. */
  @Post('students/:id/tax-code')
  setStudentTaxCode(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('student'))) id: string,
    @Body(new ZodValidationPipe(SetStudentTaxCodeSchema)) body: SetStudentTaxCode,
  ) {
    return this.people.setStudentTaxCode(ctx, id, body);
  }

  /** The outgoing principal names the new one from a date (passaggio di consegne). */
  @Post('school/principal-handover')
  handOverPrincipal(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(PrincipalHandoverSchema)) body: PrincipalHandover,
  ) {
    return this.people.handOverPrincipal(ctx, body);
  }

  /** The plesso a member of the personnel works in. */
  @Post('memberships/:id/campus')
  setMemberCampus(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('membership'))) id: string,
    @Body(new ZodValidationPipe(SetMemberCampusSchema)) body: SetMemberCampus,
  ) {
    return this.people.setMemberCampus(ctx, id, body);
  }
}
