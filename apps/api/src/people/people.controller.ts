import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  AddMemberResponseSchema,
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
  type InviteMembers,
  InviteMembersResponseSchema,
  InviteMembersSchema,
  idOf,
  type LinkStudentAccount,
  LinkStudentAccountSchema,
  type PrincipalHandover,
  PrincipalHandoverSchema,
  type SetMemberCampus,
  SetMemberCampusSchema,
  type SetMemberTaxCode,
  SetMemberTaxCodeSchema,
  type SetStudentTaxCode,
  SetStudentTaxCodeSchema,
  StudentAccountSchema,
} from '@registro/contracts';
import { badRequest } from '../common/api-errors';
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

  /**
   * Nobody chooses another person's password (SEC-2): a request that still sends `password` is
   * refused with a stable code, not silently stripped, so the client learns the person gets an
   * invitation instead.
   */
  @Post('members')
  @ApiBody({ schema: openApiSchema(AddMemberSchema) })
  @ApiOkResponse({ schema: openApiSchema(AddMemberResponseSchema) })
  addMember(@CurrentSchool() ctx: SchoolContext, @Body() raw: unknown) {
    if (typeof raw === 'object' && raw !== null && 'password' in raw)
      throw badRequest(
        'password_not_accepted',
        'La password la sceglie la persona dall’invito che riceve per email: non si manda più.',
      );
    return this.people.addMember(ctx, new ZodValidationPipe(AddMemberSchema).transform(raw));
  }

  /** A new invitation to choose the password, for some or all of the personnel (SEC-2). */
  @Post('members/invitations')
  @ApiOkResponse({ schema: openApiSchema(InviteMembersResponseSchema) })
  inviteMembers(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(InviteMembersSchema)) body: InviteMembers,
  ) {
    return this.people.inviteMembers(ctx, body);
  }

  /** The codice fiscale of a member who has none: SPID and CIE sign them in by it (SEC-1). */
  @Post('members/:userId/tax-code')
  setMemberTaxCode(
    @CurrentSchool() ctx: SchoolContext,
    @Param('userId', new ZodValidationPipe(idOf('user'))) userId: string,
    @Body(new ZodValidationPipe(SetMemberTaxCodeSchema)) body: SetMemberTaxCode,
  ) {
    return this.people.setMemberTaxCode(ctx, userId, body);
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
