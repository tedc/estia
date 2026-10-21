import { z } from 'zod';
import { ClockSchema, idOf } from './common';

export const StartConversationSchema = z.object({
  studentId: idOf('student'),
  /** The member of staff to write to, when the family starts; omitted when staff start. */
  staffId: idOf('user').optional(),
  subject: z.string().trim().min(3).max(200),
  body: z.string().trim().min(1).max(10000),
});

export const PostMessageSchema = z.object({ body: z.string().trim().min(1).max(10000) });

export const ReportMessageSchema = z.object({ reason: z.string().trim().min(3).max(1000) });
export const HandleReportSchema = z.object({ outcome: z.string().trim().min(3).max(1000) });

export const MessagingSettingsSchema = z
  .object({
    weekdays: z.array(z.number().int().min(1).max(7)).max(7),
    from: ClockSchema,
    to: ClockSchema,
  })
  .refine((v) => v.from <= v.to, { message: 'from must not follow to', path: ['to'] });

export const ConversationSummarySchema = z.object({
  id: z.string(),
  studentId: z.string(),
  studentName: z.string(),
  staffId: z.string(),
  staffName: z.string(),
  subject: z.string(),
  lastMessageAt: z.string(),
  unread: z.number(),
});

export const ConversationSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  staffId: z.string(),
  subject: z.string(),
  messages: z.array(
    z.object({
      id: z.string(),
      authorId: z.string(),
      authorName: z.string(),
      body: z.string(),
      sentAt: z.string(),
      /** My read receipt; the author's own messages count as read. */
      readAt: z.string().nullable(),
      /** Who else has read it (read receipts of the other side). */
      readBy: z.array(z.object({ userId: z.string(), readAt: z.string() })),
    }),
  ),
});

export const MessageReportSchema = z.object({
  id: z.string(),
  messageId: z.string(),
  conversationId: z.string(),
  reportedBy: z.string(),
  reason: z.string(),
  createdAt: z.string(),
  handledAt: z.string().nullable(),
  outcome: z.string().nullable(),
});

export type StartConversation = z.infer<typeof StartConversationSchema>;
export type PostMessage = z.infer<typeof PostMessageSchema>;
export type ReportMessage = z.infer<typeof ReportMessageSchema>;
export type HandleReport = z.infer<typeof HandleReportSchema>;
export type MessagingSettings = z.infer<typeof MessagingSettingsSchema>;
export type ConversationSummary = z.infer<typeof ConversationSummarySchema>;
export type Conversation = z.infer<typeof ConversationSchema>;
export type MessageReport = z.infer<typeof MessageReportSchema>;
