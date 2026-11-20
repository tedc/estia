import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type AddStudyGroupMembers,
  AddStudyGroupMembersSchema,
  CampusSchema,
  ClassSchema,
  type CreateCampus,
  CreateCampusSchema,
  type CreateClass,
  CreateClassSchema,
  type CreateCourse,
  CreateCourseSchema,
  type CreatePeriod,
  CreatePeriodSchema,
  type CreateSchoolYear,
  CreateSchoolYearSchema,
  type CreateStudyGroup,
  CreateStudyGroupSchema,
  type CreateSubject,
  CreateSubjectSchema,
  type CreateTeaching,
  CreateTeachingSchema,
  idOf,
  type RemoveStudyGroupMembers,
  RemoveStudyGroupMembersSchema,
  type SetCampusSchoolLevel,
  SetCampusSchoolLevelSchema,
  type SetClassCourse,
  SetClassCourseSchema,
  type SetClassSchoolLevel,
  SetClassSchoolLevelSchema,
  StudyGroupMemberSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { StructureService } from './structure.service';

const schoolYearIdPipe = new ZodValidationPipe(idOf('schoolYear'));
const studyGroupIdPipe = new ZodValidationPipe(idOf('studyGroup'));
const optionalSchoolYearPipe = new ZodValidationPipe(idOf('schoolYear').optional());

@ApiTags('structure')
@Controller()
@UseGuards(SchoolContextGuard)
export class StructureController {
  constructor(private readonly structure: StructureService) {}

  @Get('school-years')
  listSchoolYears(@CurrentSchool() ctx: SchoolContext) {
    return this.structure.listSchoolYears(ctx);
  }

  @Post('school-years')
  createSchoolYear(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateSchoolYearSchema)) body: CreateSchoolYear,
  ) {
    return this.structure.createSchoolYear(ctx, body);
  }

  @Get('school-years/:id/periods')
  listPeriods(@CurrentSchool() ctx: SchoolContext, @Param('id', schoolYearIdPipe) id: string) {
    return this.structure.listPeriods(ctx, id);
  }

  @Post('school-years/:id/periods')
  createPeriod(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', schoolYearIdPipe) id: string,
    @Body(new ZodValidationPipe(CreatePeriodSchema)) body: CreatePeriod,
  ) {
    return this.structure.createPeriod(ctx, id, body);
  }

  @Get('courses')
  listCourses(@CurrentSchool() ctx: SchoolContext) {
    return this.structure.listCourses(ctx);
  }

  @Post('courses')
  createCourse(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateCourseSchema)) body: CreateCourse,
  ) {
    return this.structure.createCourse(ctx, body);
  }

  /** Plessi, with the school level each may give to its new classes (ORD-2). */
  @Get('campuses')
  @ApiOkResponse({ schema: openApiSchema(z.array(CampusSchema)) })
  listCampuses(@CurrentSchool() ctx: SchoolContext) {
    return this.structure.listCampuses(ctx);
  }

  /** Sets or takes away the school level of a plesso; its classes keep their own. */
  @Post('campuses/:id/school-level')
  setCampusSchoolLevel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('campus'))) id: string,
    @Body(new ZodValidationPipe(SetCampusSchoolLevelSchema)) body: SetCampusSchoolLevel,
  ) {
    return this.structure.setCampusSchoolLevel(ctx, id, body);
  }

  @Post('campuses')
  createCampus(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateCampusSchema)) body: CreateCampus,
  ) {
    return this.structure.createCampus(ctx, body);
  }

  @Get('subjects')
  listSubjects(@CurrentSchool() ctx: SchoolContext) {
    return this.structure.listNamed(ctx, 'subjects');
  }

  @Post('subjects')
  createSubject(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateSubjectSchema)) body: CreateSubject,
  ) {
    return this.structure.createSubject(ctx, body);
  }

  @Get('classes')
  @ApiOkResponse({ schema: openApiSchema(z.array(ClassSchema)) })
  listClasses(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', optionalSchoolYearPipe) schoolYearId?: string,
  ) {
    return this.structure.listClasses(ctx, schoolYearId);
  }

  @Post('classes')
  createClass(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateClassSchema)) body: CreateClass,
  ) {
    return this.structure.createClass(ctx, body);
  }

  /** Changes the course (indirizzo) and campus (plesso) of a class already created. */
  @Post('classes/:id/course')
  setClassCourse(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Body(new ZodValidationPipe(SetClassCourseSchema)) body: SetClassCourse,
  ) {
    return this.structure.setClassCourse(ctx, id, body);
  }

  /** Changes the school level and year of course of a class already created (ORD-2). */
  @Post('classes/:id/school-level')
  setClassSchoolLevel(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('classGroup'))) id: string,
    @Body(new ZodValidationPipe(SetClassSchoolLevelSchema)) body: SetClassSchoolLevel,
  ) {
    return this.structure.setClassSchoolLevel(ctx, id, body);
  }

  @Get('study-groups')
  listStudyGroups(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', optionalSchoolYearPipe) schoolYearId?: string,
  ) {
    return this.structure.listStudyGroups(ctx, schoolYearId);
  }

  @Post('study-groups')
  createStudyGroup(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateStudyGroupSchema)) body: CreateStudyGroup,
  ) {
    return this.structure.createStudyGroup(ctx, body);
  }

  /** Who is in the group: enrollment, student and class, by name. */
  @Get('study-groups/:id/members')
  @ApiOkResponse({ schema: openApiSchema(z.array(StudyGroupMemberSchema)) })
  listMembers(@CurrentSchool() ctx: SchoolContext, @Param('id', studyGroupIdPipe) id: string) {
    return this.structure.listStudyGroupMembers(ctx, id);
  }

  @Post('study-groups/:id/members')
  addMembers(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studyGroupIdPipe) id: string,
    @Body(new ZodValidationPipe(AddStudyGroupMembersSchema)) body: AddStudyGroupMembers,
  ) {
    return this.structure.addStudyGroupMembers(ctx, id, body);
  }

  @Post('study-groups/:id/members/remove')
  removeMembers(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', studyGroupIdPipe) id: string,
    @Body(new ZodValidationPipe(RemoveStudyGroupMembersSchema)) body: RemoveStudyGroupMembers,
  ) {
    return this.structure.removeStudyGroupMembers(ctx, id, body);
  }

  @Get('teachings')
  listTeachings(
    @CurrentSchool() ctx: SchoolContext,
    @Query('classGroupId', new ZodValidationPipe(idOf('classGroup').optional()))
    classGroupId?: string,
    @Query('teacherId', new ZodValidationPipe(idOf('user').optional())) teacherId?: string,
  ) {
    return this.structure.listTeachings(ctx, {
      ...(classGroupId ? { classGroupId } : {}),
      ...(teacherId ? { teacherId } : {}),
    });
  }

  @Post('teachings')
  createTeaching(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateTeachingSchema)) body: CreateTeaching,
  ) {
    return this.structure.createTeaching(ctx, body);
  }
}
