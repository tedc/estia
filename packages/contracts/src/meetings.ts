import { z } from 'zod';
import { CancellationSchema, idOf } from './common';

/** An instant with its offset, e.g. `2026-11-05T16:00:00+01:00`. */
export const InstantSchema = z.iso.datetime({ offset: true });

export const PublishMeetingSlotSchema = z.object({
  startsAt: InstantSchema,
  durationMinutes: z.number().int().min(5).max(240),
  capacity: z.number().int().min(1).max(50).default(1),
  location: z.string().trim().max(200).default(''),
});

export const MeetingBookingSchema = z.object({
  id: z.string(),
  slotId: z.string(),
  studentId: z.string(),
  studentName: z.string(),
  guardianId: z.string(),
  guardianName: z.string(),
  cancellation: CancellationSchema,
});

/** A slot as its teacher sees it, with who booked. */
export const TeacherMeetingSlotSchema = z.object({
  id: z.string(),
  startsAt: z.string(),
  durationMinutes: z.number(),
  capacity: z.number(),
  location: z.string(),
  cancellation: CancellationSchema,
  bookings: z.array(MeetingBookingSchema),
});

/** A slot as a family sees it: availability, never other families' names. */
export const BookableMeetingSlotSchema = z.object({
  id: z.string(),
  teacherId: z.string(),
  teacherName: z.string(),
  subjectNames: z.array(z.string()),
  startsAt: z.string(),
  durationMinutes: z.number(),
  location: z.string(),
  capacity: z.number(),
  booked: z.number(),
  /** My standing booking of this slot for this student, if any. */
  myBookingId: z.string().nullable(),
});

export const BookMeetingSchema = z.object({
  slotId: idOf('meetingSlot'),
  studentId: idOf('student'),
});

export type PublishMeetingSlot = z.infer<typeof PublishMeetingSlotSchema>;
export type MeetingBooking = z.infer<typeof MeetingBookingSchema>;
export type TeacherMeetingSlot = z.infer<typeof TeacherMeetingSlotSchema>;
export type BookableMeetingSlot = z.infer<typeof BookableMeetingSlotSchema>;
export type BookMeeting = z.infer<typeof BookMeetingSchema>;
