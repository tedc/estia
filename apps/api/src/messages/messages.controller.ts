import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  ConversationSchema,
  ConversationSummarySchema,
  type HandleReport,
  HandleReportSchema,
  idOf,
  MessageReportSchema,
  type MessagingSettings,
  MessagingSettingsSchema,
  type PostMessage,
  PostMessageSchema,
  type ReportMessage,
  ReportMessageSchema,
  type StartConversation,
  StartConversationSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { openApiSchema } from '../common/openapi-schema';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { SchoolContext } from '../school-context/school-context';
import { CurrentSchool, SchoolContextGuard } from '../school-context/school-context.guard';
import { MessagesService } from './messages.service';

const conversationId = new ZodValidationPipe(idOf('conversation'));
const messageId = new ZodValidationPipe(idOf('message'));

@ApiTags('messages')
@Controller()
@UseGuards(SchoolContextGuard)
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  /** When one may write (right to disconnect), as in force: for everyone in the school. */
  @Get('school/messaging-settings')
  @ApiOkResponse({ schema: openApiSchema(MessagingSettingsSchema) })
  getSettings(@CurrentSchool() ctx: SchoolContext) {
    return this.messages.settings(ctx);
  }

  /** When one may write (right to disconnect): the presidenza decides. */
  @Post('school/messaging-settings')
  settings(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(MessagingSettingsSchema)) body: MessagingSettings,
  ) {
    return this.messages.updateSettings(ctx, body);
  }

  @Post('conversations')
  start(
    @CurrentSchool() ctx: SchoolContext,
    @Body(new ZodValidationPipe(StartConversationSchema)) body: StartConversation,
  ) {
    return this.messages.start(ctx, body);
  }

  @Get('me/conversations')
  @ApiOkResponse({ schema: openApiSchema(z.array(ConversationSummarySchema)) })
  mine(@CurrentSchool() ctx: SchoolContext) {
    return this.messages.mine(ctx);
  }

  @Get('conversations/:id')
  @ApiOkResponse({ schema: openApiSchema(ConversationSchema) })
  get(@CurrentSchool() ctx: SchoolContext, @Param('id', conversationId) id: string) {
    return this.messages.get(ctx, id);
  }

  @Post('conversations/:id/messages')
  post(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', conversationId) id: string,
    @Body(new ZodValidationPipe(PostMessageSchema)) body: PostMessage,
  ) {
    return this.messages.post(ctx, id, body);
  }

  @Post('messages/:id/read')
  read(@CurrentSchool() ctx: SchoolContext, @Param('id', messageId) id: string) {
    return this.messages.markRead(ctx, id);
  }

  /** A message reported to the presidenza, who may then read the conversation. */
  @Post('messages/:id/report')
  report(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', messageId) id: string,
    @Body(new ZodValidationPipe(ReportMessageSchema)) body: ReportMessage,
  ) {
    return this.messages.report(ctx, id, body);
  }

  @Get('message-reports')
  @ApiOkResponse({ schema: openApiSchema(z.array(MessageReportSchema)) })
  reports(@CurrentSchool() ctx: SchoolContext) {
    return this.messages.reports(ctx);
  }

  @Post('message-reports/:id/handle')
  handle(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id', new ZodValidationPipe(idOf('messageReport'))) id: string,
    @Body(new ZodValidationPipe(HandleReportSchema)) body: HandleReport,
  ) {
    return this.messages.handle(ctx, id, body);
  }
}
