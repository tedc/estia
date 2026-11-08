import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  type CreateTimetableDraft,
  CreateTimetableDraftSchema,
  idOf,
  type LockTimetableHours,
  LockTimetableHoursSchema,
  MyTimetableWishesSchema,
  type PublishTimetableDraft,
  PublishTimetableDraftSchema,
  type RegenerateTimetableDraft,
  RegenerateTimetableDraftSchema,
  type SaveMyTimetableWishes,
  SaveMyTimetableWishesSchema,
  type SaveTeacherTerms,
  SaveTeacherTermsSchema,
  type SaveTeachingLoad,
  SaveTeachingLoadSchema,
  type SaveTimetableParallelSet,
  SaveTimetableParallelSetSchema,
  type SaveTimetableSettings,
  SaveTimetableSettingsSchema,
  type SwapTimetableHours,
  SwapTimetableHoursSchema,
  TimetableDraftListSchema,
  TimetableDraftSchema,
  TimetablePlanningSchema,
  type UpdateTimetableParallelSet,
  UpdateTimetableParallelSetSchema,
} from '@registro/contracts';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { TimetableDraftsService } from './drafts.service';
import { TimetablePlanningService } from './timetable-planning.service';
import { TimetableWishesService } from './wishes.service';

@ApiTags('timetable-generator')
@Controller('timetable-generator')
@UseGuards(SchoolContextGuard)
export class TimetablePlanningController {
  constructor(
    private readonly planning: TimetablePlanningService,
    private readonly drafts: TimetableDraftsService,
    private readonly wishes: TimetableWishesService,
  ) {}

  /** Everything the generator needs for a year: week, loads of the posts, teachers, rooms. */
  @Get()
  @ApiOkResponse({ schema: openApiSchema(TimetablePlanningSchema) })
  get(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
  ) {
    return this.planning.planning(ctx, schoolYearId);
  }

  /** The school week of the year: days, morning and afternoon hours, kind of school, wishes. */
  @Post('settings')
  saveSettings(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SaveTimetableSettingsSchema)) body: SaveTimetableSettings,
  ) {
    return this.planning.saveSettings(ctx, body);
  }

  /** Weekly hours, block and rooms of a teaching post. */
  @Post('loads/:teachingId')
  saveLoad(
    @CurrentSchool() ctx: SchoolContext,
    @Param('teachingId', new ZodValidationPipe(idOf('teaching'))) teachingId: string,
    @Body(new ZodValidationPipe(SaveTeachingLoadSchema)) body: SaveTeachingLoad,
  ) {
    return this.planning.saveLoad(ctx, teachingId, body);
  }

  /** Hours away (hard) and wishes of a teacher for the year. */
  @Post('teachers/:userId')
  saveTeacherTerms(
    @CurrentSchool() ctx: SchoolContext,
    @Param('userId', new ZodValidationPipe(idOf('user'))) userId: string,
    @Body(new ZodValidationPipe(SaveTeacherTermsSchema)) body: SaveTeacherTerms,
  ) {
    return this.planning.saveTeacherTerms(ctx, userId, body);
  }

  /** The teacher's own wishes for the year, the school's rules and the published outcome (ORA-5). */
  @Get('my-wishes')
  @ApiOkResponse({ schema: openApiSchema(MyTimetableWishesSchema) })
  myWishes(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
  ) {
    return this.wishes.mine(ctx, schoolYearId);
  }

  /** The teacher writes their wishes, while the school takes them and before the deadline. */
  @Post('my-wishes')
  saveMyWishes(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SaveMyTimetableWishesSchema)) body: SaveMyTimetableWishes,
  ) {
    return this.wishes.save(ctx, body);
  }

  /** Teaching posts held at the same hours in their classes (ORA-6). */
  @Post('parallel-sets')
  createParallelSet(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(SaveTimetableParallelSetSchema)) body: SaveTimetableParallelSet,
  ) {
    return this.planning.createParallelSet(ctx, body);
  }

  /** Renames a set of posts at the same hours or changes its posts. */
  @Post('parallel-sets/:id')
  updateParallelSet(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('timetableParallelSet'))) id: string,
    @Body(new ZodValidationPipe(UpdateTimetableParallelSetSchema))
    body: UpdateTimetableParallelSet,
  ) {
    return this.planning.updateParallelSet(ctx, id, body);
  }

  /** The posts of the set go back to their own hours; the set stays, archived. */
  @Post('parallel-sets/:id/archive')
  archiveParallelSet(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('timetableParallelSet'))) id: string,
  ) {
    return this.planning.archiveParallelSet(ctx, id);
  }

  /** Asks the generator for a draft (presidenza): the worker generates it in a few seconds. */
  @Post('drafts')
  createDraft(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(CreateTimetableDraftSchema)) body: CreateTimetableDraft,
  ) {
    return this.drafts.create(ctx, body);
  }

  /** The drafts of a year with their costs, the newest first. */
  @Get('drafts')
  @ApiOkResponse({ schema: openApiSchema(TimetableDraftListSchema) })
  listDrafts(
    @CurrentSchool() ctx: SchoolContext,
    @Query('schoolYearId', new ZodValidationPipe(idOf('schoolYear'))) schoolYearId: string,
  ) {
    return this.drafts.list(ctx, schoolYearId);
  }

  /** A draft with its hours, the problems and the rules still broken, in Italian. */
  @Get('drafts/:id')
  @ApiOkResponse({ schema: openApiSchema(TimetableDraftSchema) })
  getDraft(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('timetableDraft'))) id: string,
  ) {
    return this.drafts.get(ctx, id);
  }

  /** Publishes a valid draft as the timetable in force of its classes from a date (presidenza). */
  @Post('drafts/:id/publish')
  publishDraft(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('timetableDraft'))) id: string,
    @Body(new ZodValidationPipe(PublishTimetableDraftSchema)) body: PublishTimetableDraft,
  ) {
    return this.drafts.publish(ctx, id, body);
  }

  /** Two hours of the same class exchange their lessons; refused if a hard rule breaks. */
  @Post('drafts/:id/swap')
  swapHours(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('timetableDraft'))) id: string,
    @Body(new ZodValidationPipe(SwapTimetableHoursSchema)) body: SwapTimetableHours,
  ) {
    return this.drafts.swap(ctx, id, body);
  }

  /** The locked hours of a draft, all of them (presidenza). */
  @Post('drafts/:id/locks')
  lockHours(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('timetableDraft'))) id: string,
    @Body(new ZodValidationPipe(LockTimetableHoursSchema)) body: LockTimetableHours,
  ) {
    return this.drafts.lock(ctx, id, body);
  }

  /** A new draft from today's data, with the locked hours of this one where they are. */
  @Post('drafts/:id/regenerate')
  regenerateDraft(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('timetableDraft'))) id: string,
    @Body(new ZodValidationPipe(RegenerateTimetableDraftSchema)) body: RegenerateTimetableDraft,
  ) {
    return this.drafts.regenerate(ctx, id, body);
  }
}
